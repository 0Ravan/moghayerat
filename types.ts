
export interface Transaction {
  id: string;
  type?: string;
  date: Date;
  description: string;
  debit: number;
  credit: number;
  row: number; // Original row number from Excel
}

export interface MatchedTransactionPair {
  a: Transaction;
  b: Transaction;
}

export interface ReconciliationResult {
  matched: MatchedTransactionPair[];
  unmatchedA: Transaction[];
  unmatchedB: Transaction[];
}

export interface AISuggestion {
  bestMatchIndex: number;
  confidence: 'High' | 'Medium' | 'Low';
  reasoning: string;
}

export interface ReconciliationOptions {
  matchType: 'cross' | 'direct';
  useDate: boolean;
  dateWindow: number; // in days
}