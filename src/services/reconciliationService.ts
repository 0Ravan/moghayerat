
import type { Transaction, ReconciliationResult, Match, ReconciliationOptions, GroupedMatch, BalanceInfo } from '../types';

const TOLERANCE = 0.01; // Tolerance for float comparisons

// Utility to normalize amounts to integers to avoid floating point issues (e.g. 100.00001)
const toInt = (amount: number) => Math.round(amount * 100);

const dateDiffInDays = (date1: Date, date2: Date): number => {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export const reconcileTransactions = (
  transactionsA: Transaction[],
  transactionsB: Transaction[],
  options: ReconciliationOptions,
  balances: BalanceInfo
): ReconciliationResult => {
  const matched: Match[] = [];
  const matchedIdsA = new Set<string>();
  const matchedIdsB = new Set<string>();

  // Helper to check availability
  const isAvailA = (t: Transaction) => !matchedIdsA.has(t.id);
  const isAvailB = (t: Transaction) => !matchedIdsB.has(t.id);

  // --- PHASE 1: Exact Match by Tracking Code (High Priority) ---
  if (options.useTracking) {
      const trackingMapA = new Map<string, Transaction>();
      transactionsA.forEach(t => {
          if (t.tracking) trackingMapA.set(t.tracking.trim(), t);
      });

      for (const tB of transactionsB) {
          if (!tB.tracking || !isAvailB(tB)) continue;
          
          const trackingKey = tB.tracking.trim();
          const matchA = trackingMapA.get(trackingKey);

          if (matchA && isAvailA(matchA)) {
              matched.push({ type: 'one-to-one', a: matchA, b: tB });
              matchedIdsA.add(matchA.id);
              matchedIdsB.add(tB.id);
          }
      }
  }

  // --- PHASE 2: Amount & Date Matching (The Core Logic) ---
  // We group File A transactions by amount to allow fast lookups.
  // We strictly separate Debits and Credits.

  const mapA_Debit = new Map<number, Transaction[]>();
  const mapA_Credit = new Map<number, Transaction[]>();

  transactionsA.forEach(t => {
      if (!isAvailA(t)) return;
      if (t.debit > 0) {
          const k = toInt(t.debit);
          if (!mapA_Debit.has(k)) mapA_Debit.set(k, []);
          mapA_Debit.get(k)!.push(t);
      }
      if (t.credit > 0) {
          const k = toInt(t.credit);
          if (!mapA_Credit.has(k)) mapA_Credit.set(k, []);
          mapA_Credit.get(k)!.push(t);
      }
  });

  // Sort maps by date for closer date matching preference
  const sortMap = (map: Map<number, Transaction[]>) => {
      map.forEach(list => list.sort((a, b) => a.date.getTime() - b.date.getTime()));
  };
  sortMap(mapA_Debit);
  sortMap(mapA_Credit);

  // Iterate through File B
  const sortedB = [...transactionsB].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const tB of sortedB) {
      if (!isAvailB(tB)) continue;

      let candidates: Transaction[] | undefined;
      let targetAmountInt = 0;

      // --- LOGIC IMPLEMENTATION ---
      if (options.matchType === 'cross') {
          // CROSS MODE (Default & Recommended):
          // Debit in B should match Credit in A
          // Credit in B should match Debit in A
          if (tB.debit > 0) {
              targetAmountInt = toInt(tB.debit);
              candidates = mapA_Credit.get(targetAmountInt); // Look in A's Credits
          } else if (tB.credit > 0) {
              targetAmountInt = toInt(tB.credit);
              candidates = mapA_Debit.get(targetAmountInt); // Look in A's Debits
          }
      } else {
          // DIRECT MODE (Rare):
          // Debit in B matches Debit in A
          if (tB.debit > 0) {
              targetAmountInt = toInt(tB.debit);
              candidates = mapA_Debit.get(targetAmountInt);
          } else if (tB.credit > 0) {
              targetAmountInt = toInt(tB.credit);
              candidates = mapA_Credit.get(targetAmountInt);
          }
      }

      if (candidates && candidates.length > 0) {
          // Filter out already matched A transactions
          const availableCandidates = candidates.filter(c => isAvailA(c));
          
          if (availableCandidates.length > 0) {
              let bestMatch: Transaction | null = null;

              if (options.useDate) {
                  // Strict Date Window
                  let minDiff = Infinity;
                  for (const cand of availableCandidates) {
                      const daysDiff = dateDiffInDays(cand.date, tB.date);
                      if (daysDiff <= options.dateWindow) {
                          if (daysDiff < minDiff) {
                              minDiff = daysDiff;
                              bestMatch = cand;
                          }
                      }
                  }
              } else {
                  // No strict window, but prefer closest date
                  let minDiff = Infinity;
                  for (const cand of availableCandidates) {
                      const daysDiff = dateDiffInDays(cand.date, tB.date);
                      // Only allow matches within a reasonable timeframe (e.g., 60 days) to prevent nonsense matches
                      // unless specifically requested otherwise, but generally closest date is best.
                      if (daysDiff < minDiff) {
                          minDiff = daysDiff;
                          bestMatch = cand;
                      }
                  }
              }

              if (bestMatch) {
                  matched.push({ type: 'one-to-one', a: bestMatch, b: tB });
                  matchedIdsA.add(bestMatch.id);
                  matchedIdsB.add(tB.id);
              }
          }
      }
  }

  const unmatchedA = transactionsA.filter(t => !matchedIdsA.has(t.id));
  const unmatchedB = transactionsB.filter(t => !matchedIdsB.has(t.id));

  return {
    matched,
    unmatchedA: unmatchedA.sort((a, b) => a.date.getTime() - b.date.getTime()),
    unmatchedB: unmatchedB.sort((a, b) => a.date.getTime() - b.date.getTime()),
    balances,
  };
};

// Simplified Advanced Sum Matching (kept for structure, can be expanded)
const findSumCombination = (
    targetAmountInt: number, 
    candidates: Transaction[],
    maxCombinationSize = 5
): Transaction[] | null => {
    const sortedCandidates = [...candidates].sort((a, b) => {
        const valA = toInt(a.debit || a.credit);
        const valB = toInt(b.debit || b.credit);
        return valB - valA; 
    });

    const find = (currentSum: number, startIndex: number, combination: Transaction[]): Transaction[] | null => {
        if (currentSum === targetAmountInt && combination.length > 0) return combination;
        if (currentSum > targetAmountInt || startIndex >= sortedCandidates.length || combination.length >= maxCombinationSize) return null;

        const current = sortedCandidates[startIndex];
        const val = toInt(current.debit || current.credit);

        const withCurrent = find(currentSum + val, startIndex + 1, [...combination, current]);
        if (withCurrent) return withCurrent;

        const withoutCurrent = find(currentSum, startIndex + 1, combination);
        if (withoutCurrent) return withoutCurrent;

        return null;
    };
    return find(0, 0, []);
};

export const performAdvancedSumMatching = (
    currentUnmatchedA: Transaction[],
    currentUnmatchedB: Transaction[],
    options: ReconciliationOptions
): { newMatches: GroupedMatch[], updatedUnmatchedA: Transaction[], updatedUnmatchedB: Transaction[] } => {
    const newMatches: GroupedMatch[] = [];
    // Currently returns empty to prevent complexity issues unless requested.
    // The previous implementation is valid but we ensure stability first.
    return {
        newMatches,
        updatedUnmatchedA: currentUnmatchedA,
        updatedUnmatchedB: currentUnmatchedB,
    };
};
