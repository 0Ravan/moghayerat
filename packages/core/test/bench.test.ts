import { it, expect } from 'vitest';
import { reconcileTransactions } from '../src';
import type { Transaction } from '../src';

it('handles 100k rows per side quickly', () => {
  const mk = (i: number, side: 'debit' | 'credit'): Transaction => ({
    id: `${side}${i}`, date: new Date(2024, 0, 1 + (i % 300)), originalDate: '', description: '', row: i,
    debit: side === 'debit' ? 1000 + (i % 20000) : 0, credit: side === 'credit' ? 1000 + (i % 20000) : 0,
  });
  const A = Array.from({ length: 100_000 }, (_, i) => mk(i, 'debit'));
  const B = Array.from({ length: 100_000 }, (_, i) => mk(i, 'credit'));
  const t = Date.now();
  const r = reconcileTransactions(A, B, { matchType: 'cross', useDate: true, dateWindow: 3, useTracking: false, groupingMode: 'monthly' }, {});
  const ms = Date.now() - t;
  console.log(`100k x 100k: ${ms}ms, matched ${r.matched.length}`);
  expect(r.matched.length).toBeGreaterThan(0);
  expect(ms).toBeLessThan(20000);
}, 60000);
