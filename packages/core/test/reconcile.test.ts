import { describe, it, expect } from 'vitest';
import { reconcileTransactions, performAdvancedSumMatching, normalizeTracking, dateDiffInDays } from '../src';
import type { Transaction, ReconciliationOptions } from '../src';

let n = 0;
const tx = (p: Partial<Transaction> & { d?: string }): Transaction => ({
  id: `t${++n}`, date: new Date(p.d ?? '2024-01-01T00:00:00'), originalDate: '', description: '',
  debit: 0, credit: 0, row: n, ...p,
});
const opts = (o: Partial<ReconciliationOptions> = {}): ReconciliationOptions => ({
  matchType: 'cross', useDate: false, dateWindow: 3, useTracking: false, groupingMode: 'monthly', ...o,
});
const run = (a: Transaction[], b: Transaction[], o = opts()) => reconcileTransactions(a, b, o, {});

describe('one-to-one', () => {
  it('cross: A debit matches B credit, not B debit', () => {
    const a = tx({ debit: 1000 });
    const r = run([a], [tx({ debit: 1000 })]);
    expect(r.matched).toHaveLength(0);
    expect(run([a], [tx({ credit: 1000 })]).matched).toHaveLength(1);
  });
  it('direct: same side matches', () => {
    expect(run([tx({ debit: 5 })], [tx({ debit: 5 })], opts({ matchType: 'direct' })).matched).toHaveLength(1);
  });
  it('amountTolerance is in whole rials and defaults to exact', () => {
    const a = tx({ debit: 1000 }), b = tx({ credit: 1001 });
    expect(run([a], [b]).matched).toHaveLength(0);
    expect(run([a], [b], opts({ amountTolerance: 1 })).matched).toHaveLength(1);
  });
  it('respects date window and ignores time of day', () => {
    const a = tx({ debit: 10, d: '2024-01-01T23:59:00' });
    expect(run([a], [tx({ credit: 10, d: '2024-01-02T00:01:00' })], opts({ useDate: true, dateWindow: 1 })).matched).toHaveLength(1);
    expect(run([a], [tx({ credit: 10, d: '2024-01-10' })], opts({ useDate: true, dateWindow: 3 })).matched).toHaveLength(0);
  });
  it('global best-first avoids the greedy mis-pairing', () => {
    // B1(Jan 2) greedy would grab A(Jan 3); optimal pairs B1<->A(Jan 2), B2<->A(Jan 3)
    const aNear = tx({ debit: 7, d: '2024-01-03' }), aExact = tx({ debit: 7, d: '2024-01-02' });
    const b1 = tx({ credit: 7, d: '2024-01-02' }), b2 = tx({ credit: 7, d: '2024-01-04' });
    const r = run([aNear, aExact], [b1, b2]);
    const pair = (r.matched[0] as any);
    expect(r.matched).toHaveLength(2);
    expect(r.matched.find((m: any) => m.b.id === b1.id)).toMatchObject({ a: { id: aExact.id } });
  });
  it('is deterministic regardless of input order', () => {
    const a = [tx({ debit: 9 }), tx({ debit: 9 })], b = [tx({ credit: 9 }), tx({ credit: 9 })];
    const x = run(a, b).matched.map((m: any) => [m.a.id, m.b.id]);
    const y = run([...a].reverse(), [...b].reverse()).matched.map((m: any) => [m.a.id, m.b.id]);
    expect(x.sort()).toEqual(y.sort());
  });
  it('excluded transactions are never matched but stay in unmatched lists', () => {
    const a = tx({ debit: 3, isExcluded: true });
    const r = run([a], [tx({ credit: 3 })]);
    expect(r.matched).toHaveLength(0);
    expect(r.unmatchedA).toContain(a);
  });
});

describe('tracking', () => {
  it('normalizes Persian digits', () => {
    expect(normalizeTracking('۱۲۳-ab۴')).toBe('123ab4');
  });
  it('matches Persian vs Latin tracking codes', () => {
    const r = run([tx({ debit: 100, tracking: '۱۲۳۴۵۶' })], [tx({ credit: 100, tracking: '123456' })], opts({ useTracking: true }));
    expect(r.matched).toHaveLength(1);
  });
});

describe('dates', () => {
  it('invalid date is Infinity, not 999999', () => {
    expect(dateDiffInDays(new Date('x'), new Date())).toBe(Infinity);
  });
});

describe('group matching', () => {
  it('one-to-many', () => {
    const a = tx({ debit: 1000 });
    const bs = [tx({ credit: 400 }), tx({ credit: 600 }), tx({ credit: 77 })];
    const r = performAdvancedSumMatching([a], bs, opts());
    expect(r.newMatches).toHaveLength(1);
    expect(r.newMatches[0].type).toBe('one-to-many');
    expect(r.updatedUnmatchedA).toHaveLength(0);
    expect(r.updatedUnmatchedB.map((t) => t.credit)).toEqual([77]);
  });
  it('many-to-one', () => {
    const as = [tx({ debit: 300 }), tx({ debit: 200 })];
    const r = performAdvancedSumMatching(as, [tx({ credit: 500 })], opts());
    expect(r.newMatches[0].type).toBe('many-to-one');
  });
  it('wrong direction does not match in cross mode', () => {
    const r = performAdvancedSumMatching([tx({ debit: 10 })], [tx({ debit: 4 }), tx({ debit: 6 })], opts());
    expect(r.newMatches).toHaveLength(0);
  });
});
