
import type { Transaction, ReconciliationResult, MatchedTransactionPair, ReconciliationOptions } from '../types';

const dateDiffInDays = (date1: Date, date2: Date): number => {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export const reconcileTransactions = (
  transactionsA: Transaction[],
  transactionsB: Transaction[],
  options: ReconciliationOptions
): ReconciliationResult => {
  const matched: MatchedTransactionPair[] = [];
  const unmatchedB: Transaction[] = [...transactionsB];
  
  const debitMapA = new Map<number, Transaction[]>();
  const creditMapA = new Map<number, Transaction[]>();

  for (const t of transactionsA) {
    if (t.debit > 0) {
      if (!debitMapA.has(t.debit)) debitMapA.set(t.debit, []);
      debitMapA.get(t.debit)!.push(t);
    } else if (t.credit > 0) {
      if (!creditMapA.has(t.credit)) creditMapA.set(t.credit, []);
      creditMapA.get(t.credit)!.push(t);
    }
  }

  const stillUnmatchedB: Transaction[] = [];

  for (const tB of unmatchedB) {
    const isDebitB = tB.debit > 0;
    const amountB = isDebitB ? tB.debit : tB.credit;
    
    let potentialMatchesA: Transaction[] | undefined;

    if (options.matchType === 'cross') {
      potentialMatchesA = isDebitB ? creditMapA.get(amountB) : debitMapA.get(amountB);
    } else { // 'direct'
      potentialMatchesA = isDebitB ? debitMapA.get(amountB) : creditMapA.get(amountB);
    }

    if (potentialMatchesA && potentialMatchesA.length > 0) {
      let validMatches = potentialMatchesA;

      if (options.useDate) {
        validMatches = potentialMatchesA.filter(tA => dateDiffInDays(tA.date, tB.date) <= options.dateWindow);
      }

      if (validMatches.length > 0) {
        let bestMatch: Transaction | null = null;
        let smallestDateDiff = Infinity;
        
        validMatches.forEach((tA) => {
            const dateDiff = Math.abs(tA.date.getTime() - tB.date.getTime());
            if (dateDiff < smallestDateDiff) {
                smallestDateDiff = dateDiff;
                bestMatch = tA;
            }
        });

        if (bestMatch) {
            matched.push({ a: bestMatch, b: tB });
            // Remove the matched item from the original list in the map
            const originalIndex = potentialMatchesA.findIndex(t => t.id === bestMatch!.id);
            if (originalIndex > -1) {
                potentialMatchesA.splice(originalIndex, 1);
            }
            continue; // Move to the next transaction in B
        }
      }
    }
    
    stillUnmatchedB.push(tB);
  }

  const stillUnmatchedA: Transaction[] = [
    ...Array.from(debitMapA.values()).flat(),
    ...Array.from(creditMapA.values()).flat()
  ];

  return {
    matched,
    unmatchedA: stillUnmatchedA.sort((a, b) => a.date.getTime() - b.date.getTime()),
    unmatchedB: stillUnmatchedB.sort((a, b) => a.date.getTime() - b.date.getTime()),
  };
};