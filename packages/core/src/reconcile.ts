import type {
  Transaction,
  ReconciliationResult,
  Match,
  MatchedTransactionPair,
  GroupedMatch,
  ReconciliationOptions,
  BalanceInfo,
} from './types';
import { amountOf, byDateThenRow, dateDiffInDays, normalizeTracking, sideOf } from './utils';

/** Above this many candidate pairs we fall back to a cheaper greedy scan. */
const MAX_PAIRS = 500_000;
/** Previous behaviour: tracking-code matches tolerate up to 1000 rials difference. */
const DEFAULT_TRACKING_TOLERANCE = 1000;

const amountTol = (o: ReconciliationOptions) => Math.max(0, Math.round(o.amountTolerance ?? 0));

/** Which side of A must a B transaction pair with? */
const counterSide = (side: 'debit' | 'credit', matchType: ReconciliationOptions['matchType']) =>
  matchType === 'cross' ? (side === 'debit' ? 'credit' : 'debit') : side;

type Bucket = Map<number, Transaction[]>;

const addTo = (map: Bucket, key: number, t: Transaction) => {
  const list = map.get(key);
  if (list) list.push(t);
  else map.set(key, [t]);
};

const collect = (map: Bucket, value: number, tol: number): Transaction[] => {
  if (tol === 0) return map.get(value) ?? [];
  const out: Transaction[] = [];
  for (let v = value - tol; v <= value + tol; v++) {
    const l = map.get(v);
    if (l) out.push(...l);
  }
  return out;
};

export const reconcileTransactions = (
  transactionsA: Transaction[],
  transactionsB: Transaction[],
  options: ReconciliationOptions,
  balances: BalanceInfo
): ReconciliationResult => {
  const activeA = transactionsA.filter((t) => !t.isExcluded);
  const activeB = transactionsB.filter((t) => !t.isExcluded);

  const matched: Match[] = [];
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const link = (a: Transaction, b: Transaction) => {
    matched.push({ type: 'one-to-one', a, b } as MatchedTransactionPair);
    usedA.add(a.id);
    usedB.add(b.id);
  };

  // --- Phase 0: tracking code ---
  if (options.useTracking) {
    const trackTol = options.trackingAmountTolerance ?? DEFAULT_TRACKING_TOLERANCE;
    const mapA = new Map<string, Transaction[]>();
    for (const t of activeA) {
      const key = normalizeTracking(t.tracking);
      if (key.length > 2) (mapA.get(key) ?? mapA.set(key, []).get(key)!).push(t);
    }
    for (const tB of [...activeB].sort(byDateThenRow)) {
      const key = normalizeTracking(tB.tracking);
      if (key.length <= 2) continue;
      const cand = (mapA.get(key) ?? [])
        .filter((a) => !usedA.has(a.id) && Math.abs(amountOf(a) - amountOf(tB)) <= trackTol)
        .sort((x, y) => dateDiffInDays(x.date, tB.date) - dateDiffInDays(y.date, tB.date) || byDateThenRow(x, y));
      if (cand.length) link(cand[0], tB);
    }
  }

  // --- Phase 1: amount (+ date) matching ---
  const tol = amountTol(options);
  const mapDebit: Bucket = new Map();
  const mapCredit: Bucket = new Map();
  for (const t of activeA) {
    if (usedA.has(t.id)) continue;
    if (t.debit > 0) addTo(mapDebit, amountOf({ ...t, credit: 0 }), t);
    if (t.credit > 0) addTo(mapCredit, amountOf({ ...t, debit: 0 }), t);
  }

  const candidatesFor = (tB: Transaction): Transaction[] => {
    const side = sideOf(tB);
    if (!side) return [];
    const map = counterSide(side, options.matchType) === 'debit' ? mapDebit : mapCredit;
    return collect(map, amountOf(tB), tol).filter((a) => {
      if (usedA.has(a.id)) return false;
      if (options.useDate && dateDiffInDays(a.date, tB.date) > options.dateWindow) return false;
      return true;
    });
  };

  const pendingB = activeB.filter((b) => !usedB.has(b.id));
  const pairs: { a: Transaction; b: Transaction; diff: number }[] = [];
  let overflow = false;
  for (const b of pendingB) {
    for (const a of candidatesFor(b)) {
      pairs.push({ a, b, diff: dateDiffInDays(a.date, b.date) });
      if (pairs.length > MAX_PAIRS) { overflow = true; break; }
    }
    if (overflow) break;
  }

  if (!overflow) {
    // Globally best-first: smallest date gap wins, ties broken deterministically.
    pairs.sort((p, q) => p.diff - q.diff || byDateThenRow(p.a, q.a) || byDateThenRow(p.b, q.b));
    for (const { a, b } of pairs) {
      if (usedA.has(a.id) || usedB.has(b.id)) continue;
      link(a, b);
    }
  } else {
    for (const b of [...pendingB].sort(byDateThenRow)) {
      if (usedB.has(b.id)) continue;
      let best: Transaction | null = null;
      let bestDiff = Infinity;
      for (const a of candidatesFor(b)) {
        const d = dateDiffInDays(a.date, b.date);
        if (d < bestDiff || (d === bestDiff && best && byDateThenRow(a, best) < 0)) { best = a; bestDiff = d; }
      }
      if (best) link(best, b);
    }
  }

  return {
    matched,
    unmatchedA: transactionsA.filter((t) => !usedA.has(t.id)).sort(byDateThenRow),
    unmatchedB: transactionsB.filter((t) => !usedB.has(t.id)).sort(byDateThenRow),
    balances,
  };
};

// ---------------------------------------------------------------------------
// Group (one-to-many / many-to-one) matching
// ---------------------------------------------------------------------------

const MAX_GROUP_SIZE = 5;
const MAX_CANDIDATES = 40;
const NODE_BUDGET = 20_000;

/** Find a subset (<= maxSize) of `items` whose amounts sum to `target` (within tol). */
export const findSumCombination = (
  target: number,
  items: Transaction[],
  tol = 0,
  maxSize = MAX_GROUP_SIZE
): Transaction[] | null => {
  const sorted = [...items].sort((a, b) => amountOf(b) - amountOf(a) || byDateThenRow(a, b));
  const amounts = sorted.map(amountOf);
  // suffix sums allow pruning when the remainder can never reach the target
  const suffix = new Array(sorted.length + 1).fill(0);
  for (let i = sorted.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + amounts[i];
  let nodes = 0;

  const dfs = (remaining: number, start: number, chosen: Transaction[]): Transaction[] | null => {
    if (++nodes > NODE_BUDGET) return null;
    if (chosen.length >= 2 && Math.abs(remaining) <= tol) return chosen;
    if (chosen.length >= maxSize || start >= sorted.length) return null;
    if (remaining < -tol || suffix[start] < remaining - tol) return null;
    for (let i = start; i < sorted.length; i++) {
      if (amounts[i] > remaining + tol) continue;
      const r = dfs(remaining - amounts[i], i + 1, [...chosen, sorted[i]]);
      if (r) return r;
    }
    return null;
  };
  return dfs(target, 0, []);
};

export const performAdvancedSumMatching = (
  currentUnmatchedA: Transaction[],
  currentUnmatchedB: Transaction[],
  options: ReconciliationOptions
): { newMatches: GroupedMatch[]; updatedUnmatchedA: Transaction[]; updatedUnmatchedB: Transaction[] } => {
  const tol = amountTol(options);
  const poolA = currentUnmatchedA.filter((t) => !t.isExcluded && sideOf(t));
  const poolB = currentUnmatchedB.filter((t) => !t.isExcluded && sideOf(t));
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const newMatches: GroupedMatch[] = [];

  const run = (
    singles: Transaction[],
    others: Transaction[],
    usedS: Set<string>,
    usedO: Set<string>,
    singleIsA: boolean
  ) => {
    for (const s of [...singles].sort(byDateThenRow)) {
      if (usedS.has(s.id)) continue;
      const target = amountOf(s);
      if (target <= 0) continue;
      const needSide = counterSide(sideOf(s)!, options.matchType);
      const cands = others
        .filter((o) => !usedO.has(o.id) && sideOf(o) === needSide && amountOf(o) <= target + tol)
        .filter((o) => !options.useDate || dateDiffInDays(o.date, s.date) <= options.dateWindow)
        .sort((x, y) => dateDiffInDays(x.date, s.date) - dateDiffInDays(y.date, s.date) || byDateThenRow(x, y))
        .slice(0, MAX_CANDIDATES);
      const combo = findSumCombination(target, cands, tol);
      if (!combo) continue;
      usedS.add(s.id);
      combo.forEach((c) => usedO.add(c.id));
      newMatches.push(
        singleIsA
          ? { type: 'one-to-many', a: [s], b: combo }
          : { type: 'many-to-one', a: combo, b: [s] }
      );
    }
  };

  run(poolA, poolB, usedA, usedB, true);
  run(poolB, poolA, usedB, usedA, false);

  return {
    newMatches,
    updatedUnmatchedA: currentUnmatchedA.filter((t) => !usedA.has(t.id)).sort(byDateThenRow),
    updatedUnmatchedB: currentUnmatchedB.filter((t) => !usedB.has(t.id)).sort(byDateThenRow),
  };
};
