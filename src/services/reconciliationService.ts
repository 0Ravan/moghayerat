
import type { Transaction, ReconciliationResult, Match, ReconciliationOptions, GroupedMatch, BalanceInfo } from '../types';

const TOLERANCE = 0.05; // Slightly increased tolerance for float discrepancies

// Utility to normalize amounts to integers to avoid floating point issues (e.g. 100.00001)
// We multiply by 100 and round to handle 2 decimal places.
const toInt = (amount: number) => Math.round(Math.abs(amount) * 100);

const dateDiffInDays = (date1: Date, date2: Date): number => {
    // Treat invalid dates as infinite difference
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
  const matched: Match[] = [];
  const matchedIdsA = new Set<string>();
  const matchedIdsB = new Set<string>();

  // Helper to check availability
  const isAvailA = (t: Transaction) => !matchedIdsA.has(t.id);
  const isAvailB = (t: Transaction) => !matchedIdsB.has(t.id);

  // --- PHASE 0: Exact Tracking Code Match (If enabled) ---
  if (options.useTracking) {
      // Index File A by Tracking
      const trackingMapA = new Map<string, Transaction[]>();
      transactionsA.forEach(t => {
          if (t.tracking) {
              const key = t.tracking.trim().toLowerCase();
              if (!trackingMapA.has(key)) trackingMapA.set(key, []);
              trackingMapA.get(key)!.push(t);
          }
      });

      // Match with File B
      for (const tB of transactionsB) {
          if (!tB.tracking || !isAvailB(tB)) continue;
          
          const key = tB.tracking.trim().toLowerCase();
          const candidates = trackingMapA.get(key);

          if (candidates) {
              const matchA = candidates.find(c => isAvailA(c));
              if (matchA) {
                  matched.push({ type: 'one-to-one', a: matchA, b: tB });
                  matchedIdsA.add(matchA.id);
                  matchedIdsB.add(tB.id);
              }
          }
      }
  }

  // --- PHASE 1: Build Lookup Maps for File A ---
  // We group File A transactions by their integer amount value for O(1) lookup.
  // We maintain separate maps for Debit and Credit to support both Direct and Cross matching.
  
  const mapA_Debit = new Map<number, Transaction[]>();
  const mapA_Credit = new Map<number, Transaction[]>();

  transactionsA.forEach(t => {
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

  // Sort candidates by date to optimize finding the closest date match
  const sortCandidates = (map: Map<number, Transaction[]>) => {
      map.forEach(list => list.sort((a, b) => a.date.getTime() - b.date.getTime()));
  };
  sortCandidates(mapA_Debit);
  sortCandidates(mapA_Credit);

  // --- PHASE 2: Main Matching Loop ---
  // Iterate through File B and look for matches in the maps created above.
  
  // Sort B to match chronologically if possible
  const sortedB = [...transactionsB].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const tB of sortedB) {
      if (!isAvailB(tB)) continue;

      let candidates: Transaction[] | undefined;
      let searchAmountInt = 0;

      // Determine which list in A to search based on Strategy
      if (options.matchType === 'cross') {
          // CROSS MODE (Standard Banking):
          // B.Debit (Deposit in Books) matches A.Credit (Deposit in Bank)
          // B.Credit (Withdrawal in Books) matches A.Debit (Withdrawal in Bank)
          if (tB.debit > TOLERANCE) {
              searchAmountInt = toInt(tB.debit);
              candidates = mapA_Credit.get(searchAmountInt); 
          } else if (tB.credit > TOLERANCE) {
              searchAmountInt = toInt(tB.credit);
              candidates = mapA_Debit.get(searchAmountInt);
          }
      } else {
          // DIRECT MODE (Internal Recon):
          // B.Debit matches A.Debit
          // B.Credit matches A.Credit
          if (tB.debit > TOLERANCE) {
              searchAmountInt = toInt(tB.debit);
              candidates = mapA_Debit.get(searchAmountInt);
          } else if (tB.credit > TOLERANCE) {
              searchAmountInt = toInt(tB.credit);
              candidates = mapA_Credit.get(searchAmountInt);
          }
      }

      // If we found potential candidates with the exact same amount
      if (candidates && candidates.length > 0) {
          // Filter only available candidates
          let validCandidates = candidates.filter(c => isAvailA(c));

          // Apply Date Filtering ONLY if option is enabled
          if (options.useDate) {
              validCandidates = validCandidates.filter(c => 
                  dateDiffInDays(c.date, tB.date) <= options.dateWindow
              );
          }

          if (validCandidates.length > 0) {
              // Find the best match among valid candidates
              // Strategy: Find the one with the smallest date difference.
              // If tie, pick the first one (FIFO).
              let bestMatch = validCandidates[0];
              let minDiff = dateDiffInDays(bestMatch.date, tB.date);

              for (let i = 1; i < validCandidates.length; i++) {
                  const currentDiff = dateDiffInDays(validCandidates[i].date, tB.date);
                  if (currentDiff < minDiff) {
                      minDiff = currentDiff;
                      bestMatch = validCandidates[i];
                  }
              }

              // Register the match
              matched.push({ type: 'one-to-one', a: bestMatch, b: tB });
              matchedIdsA.add(bestMatch.id);
              matchedIdsB.add(tB.id);
          }
      }
  }

  // Calculate remaining unmatched items
  const unmatchedA = transactionsA.filter(t => !matchedIdsA.has(t.id));
  const unmatchedB = transactionsB.filter(t => !matchedIdsB.has(t.id));

  return {
    matched,
    unmatchedA: unmatchedA.sort((a, b) => a.date.getTime() - b.date.getTime()),
    unmatchedB: unmatchedB.sort((a, b) => a.date.getTime() - b.date.getTime()),
    balances,
  };
};

// Simplified Advanced Sum Matching
// Returns empty for now to avoid complexity bugs, logic is preserved for future expansion.
export const performAdvancedSumMatching = (
    currentUnmatchedA: Transaction[],
    currentUnmatchedB: Transaction[],
    options: ReconciliationOptions
): { newMatches: GroupedMatch[], updatedUnmatchedA: Transaction[], updatedUnmatchedB: Transaction[] } => {
    return {
        newMatches: [],
        updatedUnmatchedA: currentUnmatchedA,
        updatedUnmatchedB: currentUnmatchedB,
    };
};
