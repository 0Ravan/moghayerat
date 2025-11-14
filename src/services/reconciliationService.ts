import type { Transaction, ReconciliationResult, Match, ReconciliationOptions, GroupedMatch, BalanceInfo } from '../types';

const TOLERANCE = 0.01; // Tolerance for float comparisons

const dateDiffInDays = (date1: Date, date2: Date): number => {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

// Finds one combination of transactions that sum up to a target amount.
const findSumCombination = (
    targetAmount: number, 
    candidates: Transaction[],
    maxCombinationSize = 5 // To prevent performance issues
): Transaction[] | null => {
    const sortedCandidates = [...candidates].sort((a, b) => (b.debit || b.credit) - (a.debit || a.credit));

    const find = (target: number, startIndex: number, combination: Transaction[]): Transaction[] | null => {
        if (Math.abs(target) < TOLERANCE && combination.length > 0) {
            return combination;
        }
        if (target < -TOLERANCE || startIndex >= sortedCandidates.length || combination.length >= maxCombinationSize) {
            return null;
        }

        const current = sortedCandidates[startIndex];
        const amount = current.debit || current.credit;

        // Option 1: Include current transaction
        if (amount <= target + TOLERANCE) {
            const resultWith = find(target - amount, startIndex + 1, [...combination, current]);
            if (resultWith) return resultWith;
        }

        // Option 2: Skip current transaction
        const resultWithout = find(target, startIndex + 1, combination);
        if (resultWithout) return resultWithout;

        return null;
    };
    
    return find(targetAmount, 0, []);
};

// Advanced sum matching for many-to-one, one-to-many, and many-to-many.
const findAdvancedSumMatches = (
    unmatchedA: Transaction[],
    unmatchedB: Transaction[],
    options: ReconciliationOptions
): { newMatches: GroupedMatch[], remainingA: Transaction[], remainingB: Transaction[] } => {
    
    let remainingA = [...unmatchedA];
    let remainingB = [...unmatchedB];
    const newMatches: GroupedMatch[] = [];
    const matchedIdsA = new Set<string>();
    const matchedIdsB = new Set<string>();

    const makeMatch = (groupA: Transaction[], groupB: Transaction[], type: GroupedMatch['type']) => {
        newMatches.push({ type, a: groupA, b: groupB });
        groupA.forEach(t => matchedIdsA.add(t.id));
        groupB.forEach(t => matchedIdsB.add(t.id));
    };

    // Phase 1: one-to-many and many-to-one
    for (const single of remainingA) {
        if (matchedIdsA.has(single.id)) continue;
        const amount = single.debit || single.credit;
        if (amount <= TOLERANCE) continue;

        const candidates = remainingB.filter(c => !matchedIdsB.has(c.id));
        const combination = findSumCombination(amount, candidates, 5);
        if (combination) {
            makeMatch([single], combination, 'one-to-many');
        }
    }
    for (const single of remainingB) {
        if (matchedIdsB.has(single.id)) continue;
        const amount = single.debit || single.credit;
        if (amount <= TOLERANCE) continue;
        
        const candidates = remainingA.filter(c => !matchedIdsA.has(c.id));
        const combination = findSumCombination(amount, candidates, 5);
        if (combination) {
            makeMatch(combination, [single], 'many-to-one');
        }
    }
    
    remainingA = remainingA.filter(t => !matchedIdsA.has(t.id));
    remainingB = remainingB.filter(t => !matchedIdsB.has(t.id));

    // Phase 2: many-to-many (simple version: 2-to-2)
    const sumsA = new Map<number, Transaction[]>();
    for (let i = 0; i < remainingA.length; i++) {
        for (let j = i + 1; j < remainingA.length; j++) {
            const t1 = remainingA[i];
            const t2 = remainingA[j];
            const sum = (t1.debit || t1.credit) + (t2.debit || t2.credit);
            if (sum > TOLERANCE) {
                sumsA.set(Math.round(sum / TOLERANCE), [t1, t2]);
            }
        }
    }

    if (sumsA.size > 0) {
        for (let i = 0; i < remainingB.length; i++) {
            if (matchedIdsB.has(remainingB[i].id)) continue;
            for (let j = i + 1; j < remainingB.length; j++) {
                if (matchedIdsB.has(remainingB[j].id)) continue;
                
                const t1 = remainingB[i];
                const t2 = remainingB[j];
                const sum = (t1.debit || t1.credit) + (t2.debit || t2.credit);
                const roundedSum = Math.round(sum / TOLERANCE);

                if (sumsA.has(roundedSum)) {
                    const groupA = sumsA.get(roundedSum)!;
                    if (!groupA.some(t => matchedIdsA.has(t.id))) {
                        makeMatch(groupA, [t1, t2], 'many-to-many');
                        sumsA.delete(roundedSum); // Prevent re-use
                        break; // Move to next item in outer loop
                    }
                }
            }
        }
    }

    return {
        newMatches,
        remainingA: unmatchedA.filter(t => !matchedIdsA.has(t.id)),
        remainingB: unmatchedB.filter(t => !matchedIdsB.has(t.id)),
    };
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

  // Create maps for efficient lookup
  const amountMapA = new Map<number, Transaction[]>();
  transactionsA.forEach(t => {
    const amount = t.debit || t.credit;
    if (amount > 0) {
        if (!amountMapA.has(amount)) amountMapA.set(amount, []);
        amountMapA.get(amount)!.push(t);
    }
  });

  for (const tB of transactionsB) {
    const amountB = tB.debit || tB.credit;
    if (amountB <= 0) continue;

    const potentialMatchesA = amountMapA.get(amountB);

    if (potentialMatchesA) {
      const availableMatches = potentialMatchesA.filter(tA => !matchedIdsA.has(tA.id));
      let bestMatch: Transaction | null = null;
      
      // Filter based on options
      const filteredMatches = availableMatches.filter(tA => {
        const isCrossMatch = (tA.debit > 0 && tB.credit > 0) || (tA.credit > 0 && tB.debit > 0);
        const isDirectMatch = (tA.debit > 0 && tB.debit > 0) || (tA.credit > 0 && tB.credit > 0);
        
        if (options.matchType === 'cross' && !isCrossMatch) return false;
        if (options.matchType === 'direct' && !isDirectMatch) return false;

        if (options.useDate && dateDiffInDays(tA.date, tB.date) > options.dateWindow) return false;

        if (options.useTracking) {
            // If tracking is used, it MUST match. Empty/null tracking codes don't match each other.
            return tA.tracking && tB.tracking && tA.tracking === tB.tracking;
        }
        
        return true;
      });

      if (filteredMatches.length > 0) {
        // If tracking is used, any filtered match is perfect. Otherwise, find closest date.
        if (options.useTracking) {
             bestMatch = filteredMatches[0];
        } else {
            bestMatch = filteredMatches.reduce((best, current) => {
                const diffBest = dateDiffInDays(best.date, tB.date);
                const diffCurrent = dateDiffInDays(current.date, tB.date);
                return diffCurrent < diffBest ? current : best;
            });
        }
      }

      if (bestMatch) {
        matched.push({ type: 'one-to-one', a: bestMatch, b: tB });
        matchedIdsA.add(bestMatch.id);
        matchedIdsB.add(tB.id);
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


export const performAdvancedSumMatching = (
    currentUnmatchedA: Transaction[],
    currentUnmatchedB: Transaction[],
    options: ReconciliationOptions
): { newMatches: GroupedMatch[], updatedUnmatchedA: Transaction[], updatedUnmatchedB: Transaction[] } => {
    const { newMatches, remainingA, remainingB } = findAdvancedSumMatches(currentUnmatchedA, currentUnmatchedB, options);
    return {
        newMatches,
        updatedUnmatchedA: remainingA.sort((a, b) => a.date.getTime() - b.date.getTime()),
        updatedUnmatchedB: remainingB.sort((a, b) => a.date.getTime() - b.date.getTime()),
    };
};
