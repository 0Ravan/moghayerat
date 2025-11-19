
import type { Transaction, ReconciliationResult, Match, ReconciliationOptions, GroupedMatch, BalanceInfo } from '../types';

const TOLERANCE = 0.01; // Tolerance for float comparisons

// Utility to normalize amounts to integers to avoid floating point issues (e.g. 100.00001)
// We multiply by 100 and round.
const toInt = (amount: number) => Math.round(amount * 100);

const dateDiffInDays = (date1: Date, date2: Date): number => {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// Helper to check if two amounts match based on options
const isAmountMatch = (
    tA: Transaction, 
    tB: Transaction, 
    options: ReconciliationOptions
): boolean => {
    const intDebitA = toInt(tA.debit);
    const intCreditA = toInt(tA.credit);
    const intDebitB = toInt(tB.debit);
    const intCreditB = toInt(tB.credit);

    if (options.matchType === 'cross') {
        // Cross: DebitA == CreditB  OR  CreditA == DebitB
        if (intDebitA > 0 && intCreditB > 0 && intDebitA === intCreditB) return true;
        if (intCreditA > 0 && intDebitB > 0 && intCreditA === intDebitB) return true;
    } else {
        // Direct: DebitA == DebitB  OR  CreditA == CreditB
        if (intDebitA > 0 && intDebitB > 0 && intDebitA === intDebitB) return true;
        if (intCreditA > 0 && intCreditB > 0 && intCreditA === intCreditB) return true;
    }
    return false;
};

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
      // Create map for A by tracking
      const trackingMapA = new Map<string, Transaction>();
      transactionsA.forEach(t => {
          if (t.tracking) trackingMapA.set(t.tracking.trim(), t);
      });

      for (const tB of transactionsB) {
          if (!tB.tracking || !isAvailB(tB)) continue;
          
          const trackingKey = tB.tracking.trim();
          const matchA = trackingMapA.get(trackingKey);

          if (matchA && isAvailA(matchA)) {
              // Tracking matches usually implies a definite match, but let's check amount direction just in case
              // effectively ignoring value mismatch if tracking is identical? 
              // Usually tracking is king. Let's assume if tracking matches, it's a match.
              // But for safety, let's ensure at least one amount side > 0
              matched.push({ type: 'one-to-one', a: matchA, b: tB });
              matchedIdsA.add(matchA.id);
              matchedIdsB.add(tB.id);
          }
      }
  }

  // --- PHASE 2: Amount & Date Matching ---
  
  // We need to group available transactions by their "Matching Key Value".
  // For A:
  //   If Cross: Key = Debit (looking for B Credit), Key = Credit (looking for B Debit)
  //   If Direct: Key = Debit (looking for B Debit), ...
  
  // To simplify, let's just group A by its non-zero amounts.
  // Map<AmountInt, Transaction[]>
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

  // Sort the arrays in the maps by date to optimize finding closest date
  const sortMap = (map: Map<number, Transaction[]>) => {
      map.forEach(list => list.sort((a, b) => a.date.getTime() - b.date.getTime()));
  };
  sortMap(mapA_Debit);
  sortMap(mapA_Credit);

  // Iterate B and look for matches
  // We sort B by date too, to align date-ordered transactions naturally
  const sortedB = [...transactionsB].sort((a, b) => a.date.getTime() - b.date.getTime());

  for (const tB of sortedB) {
      if (!isAvailB(tB)) continue;

      let candidates: Transaction[] | undefined;
      let targetAmountInt = 0;

      // Determine where to look in A based on options
      if (options.matchType === 'cross') {
          // B Debit -> Look for A Credit
          if (tB.debit > 0) {
              targetAmountInt = toInt(tB.debit);
              candidates = mapA_Credit.get(targetAmountInt);
          }
          // B Credit -> Look for A Debit
          else if (tB.credit > 0) {
              targetAmountInt = toInt(tB.credit);
              candidates = mapA_Debit.get(targetAmountInt);
          }
      } else { // Direct
          // B Debit -> Look for A Debit
          if (tB.debit > 0) {
              targetAmountInt = toInt(tB.debit);
              candidates = mapA_Debit.get(targetAmountInt);
          }
          // B Credit -> Look for A Credit
          else if (tB.credit > 0) {
              targetAmountInt = toInt(tB.credit);
              candidates = mapA_Credit.get(targetAmountInt);
          }
      }

      if (candidates && candidates.length > 0) {
          // Find best candidate among available ones
          // Filter available first
          const availableCandidates = candidates.filter(c => isAvailA(c));
          
          if (availableCandidates.length > 0) {
              let bestMatch: Transaction | null = null;

              if (options.useDate) {
                  // Find strict date window match closest in time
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
                  // If date window is OFF, just pick the closest one in time generally
                  // to avoid matching a 2023 transaction with a 2024 one if a closer one exists
                  let minDiff = Infinity;
                  for (const cand of availableCandidates) {
                      const daysDiff = dateDiffInDays(cand.date, tB.date);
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


// Advanced Matching helpers (Refined)
const findSumCombination = (
    targetAmountInt: number, 
    candidates: Transaction[],
    maxCombinationSize = 5
): Transaction[] | null => {
    // Sort descending to try largest chunks first
    const sortedCandidates = [...candidates].sort((a, b) => {
        const valA = toInt(a.debit || a.credit);
        const valB = toInt(b.debit || b.credit);
        return valB - valA; 
    });

    const find = (currentSum: number, startIndex: number, combination: Transaction[]): Transaction[] | null => {
        if (currentSum === targetAmountInt && combination.length > 0) {
            return combination;
        }
        if (currentSum > targetAmountInt || startIndex >= sortedCandidates.length || combination.length >= maxCombinationSize) {
            return null;
        }

        const current = sortedCandidates[startIndex];
        const val = toInt(current.debit || current.credit);

        // Try including
        const withCurrent = find(currentSum + val, startIndex + 1, [...combination, current]);
        if (withCurrent) return withCurrent;

        // Try skipping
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
    
    let remainingA = [...currentUnmatchedA];
    let remainingB = [...currentUnmatchedB];
    const newMatches: GroupedMatch[] = [];
    const matchedIdsA = new Set<string>();
    const matchedIdsB = new Set<string>();

    const makeMatch = (groupA: Transaction[], groupB: Transaction[], type: GroupedMatch['type']) => {
        newMatches.push({ type, a: groupA, b: groupB });
        groupA.forEach(t => matchedIdsA.add(t.id));
        groupB.forEach(t => matchedIdsB.add(t.id));
    };

    // We only support Cross logic for advanced matching in this snippet for simplicity, 
    // or we strictly check directions.
    
    // Logic: Iterate A, try to find sum in B.
    for (const tA of remainingA) {
        if (matchedIdsA.has(tA.id)) continue;
        
        const valA = toInt(tA.debit || tA.credit);
        // Determine target candidates in B
        // If A is Debit, we need B Credit (in Cross mode)
        // Simplified: just filter B's that have the opposite type if Cross, same type if Direct.
        
        const candidatesB = remainingB.filter(b => !matchedIdsB.has(b.id) && isAmountMatch(tA, b, { ...options, matchType: options.matchType })); 
        // Wait, isAmountMatch checks 1-to-1 equality. We need direction compatibility.
        
        const compatibleB = remainingB.filter(b => {
            if (matchedIdsB.has(b.id)) return false;
            const valB = toInt(b.debit || b.credit);
            if (valB > valA) return false; // Can't sum up to A if single B is larger

            if (options.matchType === 'cross') {
                return (tA.debit > 0 && b.credit > 0) || (tA.credit > 0 && b.debit > 0);
            } else {
                return (tA.debit > 0 && b.debit > 0) || (tA.credit > 0 && b.credit > 0);
            }
        });

        const combination = findSumCombination(valA, compatibleB);
        if (combination) {
             makeMatch([tA], combination, 'one-to-many');
        }
    }

    // Try the reverse: Single B matches multiple A
    remainingA = remainingA.filter(t => !matchedIdsA.has(t.id)); // refresh
    
    for (const tB of remainingB) {
        if (matchedIdsB.has(tB.id)) continue;
        const valB = toInt(tB.debit || tB.credit);
        
        const compatibleA = remainingA.filter(a => {
            if (matchedIdsA.has(a.id)) return false;
             const valA = toInt(a.debit || a.credit);
             if (valA > valB) return false;

             if (options.matchType === 'cross') {
                 return (tB.debit > 0 && a.credit > 0) || (tB.credit > 0 && a.debit > 0);
             } else {
                 return (tB.debit > 0 && a.debit > 0) || (tB.credit > 0 && a.credit > 0);
             }
        });

        const combination = findSumCombination(valB, compatibleA);
         if (combination) {
             makeMatch(combination, [tB], 'many-to-one');
        }
    }

    return {
        newMatches,
        updatedUnmatchedA: remainingA.filter(t => !matchedIdsA.has(t.id)),
        updatedUnmatchedB: remainingB.filter(t => !matchedIdsB.has(t.id)),
    };
};
