
export interface Transaction {
  id: string;
  type?: string;
  date: Date; // Normalized Gregorian date for sorting/calculations
  originalDate: string; // Raw string from Excel for display
  monthIndex?: number; // 1-12 for Persian months, 0 if unknown
  description: string;
  debit: number;
  credit: number;
  row: number; // Original row number from Excel
  tracking?: string; // New optional tracking field
  isExcluded?: boolean; // New field for exclusion logic
}

// Represents a simple one-to-one match
export interface MatchedTransactionPair {
  type: 'one-to-one';
  a: Transaction;
  b: Transaction;
}

// Represents a match where multiple items from one list sum up to one or more items in another
export interface GroupedMatch {
  type: 'many-to-one' | 'one-to-many' | 'many-to-many';
  a: Transaction[]; // Always an array, even if one item
  b: Transaction[]; // Always an array, even if one item
}

export type Match = MatchedTransactionPair | GroupedMatch;

export interface Balance {
  amount: number;
  type: 'debit' | 'credit';
}

export interface BalanceInfo {
  balanceA?: Balance;
  balanceB?: Balance;
}

export interface ReconciliationResult {
  matched: Match[];
  unmatchedA: Transaction[];
  unmatchedB: Transaction[];
  balances?: BalanceInfo;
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
  useTracking: boolean; // New option for matching by tracking code
  groupingMode: 'monthly' | 'daily'; // New option for view/export mode
  amountTolerance?: number; // allowed amount difference in whole rials (default 0)
  trackingAmountTolerance?: number; // amount tolerance for tracking-code matches (default 1000)
}
