
import type { Transaction, ReconciliationResult, Match, ReconciliationOptions, GroupedMatch, BalanceInfo } from '../types';

const TOLERANCE = 0.5; // Tolerance for float discrepancies

// Convert amount to integer cents/rials to avoid float issues
const toInt = (amount: number) => Math.round(Math.abs(amount) * 100);

const dateDiffInDays = (date1: Date, date2: Date): number => {
    if (!date1 || !date2 || isNaN(date1.getTime()) || isNaN(date2.getTime())) return 999999;
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export const reconcileTransactions = (
  transactionsA: Transaction[],
  transactionsB: Transaction[],
  options: ReconciliationOptions,
  balances: BalanceInfo
): ReconciliationResult => {
  // Filter out excluded transactions right at the start
  const activeA = transactionsA.filter(t => !t.isExcluded);
  const activeB = transactionsB.filter(t => !t.isExcluded);

  const matched: Match[] = [];
  const matchedIdsA = new Set<string>();
  const matchedIdsB = new Set<string>();

  const isAvailA = (t: Transaction) => !matchedIdsA.has(t.id);
  const isAvailB = (t: Transaction) => !matchedIdsB.has(t.id);

  // --- PHASE 0: Tracking Code Match ---
  if (options.useTracking) {
      const trackingMapA = new Map<string, Transaction[]>();
      activeA.forEach(t => {
          if (t.tracking) {
              // Normalize tracking: remove non-alphanumeric, lowercase
              const key = String(t.tracking).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
              if (key.length > 2) { // minimal length to avoid noise
                  if (!trackingMapA.has(key)) trackingMapA.set(key, []);
                  trackingMapA.get(key)!.push(t);
              }
          }
      });

      for (const tB of activeB) {
          if (!tB.tracking || !isAvailB(tB)) continue;
          
          const key = String(tB.tracking).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          if (key.length <= 2) continue;

          const candidates = trackingMapA.get(key);
          if (candidates) {
              const matchA = candidates.find(c => isAvailA(c));
              if (matchA) {
                  // Loosely enforce amount check for tracking matches
                  const amountA = matchA.debit || matchA.credit;
                  const amountB = tB.debit || tB.credit;
                  if (Math.abs(amountA - amountB) < 1000) { // 1000 tolerance
                      matched.push({ type: 'one-to-one', a: matchA, b: tB });
                      matchedIdsA.add(matchA.id);
                      matchedIdsB.add(tB.id);
                  }
              }
          }
      }
  }

  // --- PHASE 1: Build Lookup Maps for File A ---
  const mapA_Debit = new Map<number, Transaction[]>();
  const mapA_Credit = new Map<number, Transaction[]>();

  activeA.forEach(t => {
      if (!isAvailA(t)) return;
      
      if (t.debit > TOLERANCE) {
          const k = toInt(t.debit);
          if (!mapA_Debit.has(k)) mapA_Debit.set(k, []);
          mapA_Debit.get(k)!.push(t);
      }
      
      if (t.credit > TOLERANCE) {
          const k = toInt(t.credit);
          if (!mapA_Credit.has(k)) mapA_Credit.set(k, []);
          mapA_Credit.get(k)!.push(t);
      }
  });

  const sortCandidates = (map: Map<number, Transaction[]>) => {
      map.forEach(list => list.sort((a, b) => a.date.getTime() - b.date.getTime()));
  };
  sortCandidates(mapA_Debit);
  sortCandidates(mapA_Credit);

  // Helper to get candidates with fuzzy tolerance (+/- 1 unit)
  const getCandidates = (map: Map<number, Transaction[]>, val: number): Transaction[] => {
      const list: Transaction[] = [];
      if (map.has(val)) list.push(...map.get(val)!);
      // Check neighbors for floating point rounding differences
      if (map.has(val - 1)) list.push(...map.get(val - 1)!);
      if (map.has(val + 1)) list.push(...map.get(val + 1)!);
      return list;
  };

  // --- PHASE 2: Main Matching Loop ---
  const sortedB = [...activeB].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const tB of sortedB) {
      if (!isAvailB(tB)) continue;

      let candidates: Transaction[] = [];
      let searchAmountInt = 0;

      // CROSS MODE:
      // If tB is DEBIT (money entered B), it matches A CREDIT (money entered A).
      // If tB is CREDIT (money left B), it matches A DEBIT (money left A).
      
      if (options.matchType === 'cross') {
          if (tB.debit > TOLERANCE) {
              searchAmountInt = toInt(tB.debit);
              candidates = getCandidates(mapA_Credit, searchAmountInt);
          } else if (tB.credit > TOLERANCE) {
              searchAmountInt = toInt(tB.credit);
              candidates = getCandidates(mapA_Debit, searchAmountInt);
          }
      } else {
          // DIRECT MODE
          if (tB.debit > TOLERANCE) {
              searchAmountInt = toInt(tB.debit);
              candidates = getCandidates(mapA_Debit, searchAmountInt);
          } else if (tB.credit > TOLERANCE) {
              searchAmountInt = toInt(tB.credit);
              candidates = getCandidates(mapA_Credit, searchAmountInt);
          }
      }

      if (candidates && candidates.length > 0) {
          let validCandidates = candidates.filter(c => isAvailA(c));

          if (options.useDate) {
              validCandidates = validCandidates.filter(c => 
                  dateDiffInDays(c.date, tB.date) <= options.dateWindow
              );
          }

          if (validCandidates.length > 0) {
              // Best match: closest date
              let bestMatch = validCandidates[0];
              let minDiff = dateDiffInDays(bestMatch.date, tB.date);

              for (let i = 1; i < validCandidates.length; i++) {
                  const currentDiff = dateDiffInDays(validCandidates[i].date, tB.date);
                  if (currentDiff < minDiff) {
                      minDiff = currentDiff;
                      bestMatch = validCandidates[i];
                  }
              }

              matched.push({ type: 'one-to-one', a: bestMatch, b: tB });
              matchedIdsA.add(bestMatch.id);
              matchedIdsB.add(tB.id);
          }
      }
  }

  // Include excluded items in the "unmatched" lists but they will be filtered visually or logically later if needed
  // Actually, for the Result object, we should return ALL transactions, so the user can toggle them back.
  // The 'unmatched' sets should include everything NOT in 'matched'.
  
  const unmatchedA = transactionsA.filter(t => !matchedIdsA.has(t.id));
  const unmatchedB = transactionsB.filter(t => !matchedIdsB.has(t.id));

  return {
    matched,
    unmatchedA: unmatchedA.sort((a, b) => a.date.getTime() - b.date.getTime()),
    unmatchedB: unmatchedB.sort((a, b) => a.date.getTime() - b.date.getTime()),
    balances,
  };
};

export const performAdvancedSumMatching = (
    currentUnmatchedA: Transaction[],
    currentUnmatchedB: Transaction[],
    options: ReconciliationOptions
): { newMatches: GroupedMatch[], updatedUnmatchedA: Transaction[], updatedUnmatchedB: Transaction[] } => {
    // Note: Advanced matching also needs to respect isExcluded
    // Placeholder for advanced many-to-many logic
    return {
        newMatches: [],
        updatedUnmatchedA: currentUnmatchedA,
        updatedUnmatchedB: currentUnmatchedB,
    };
};
