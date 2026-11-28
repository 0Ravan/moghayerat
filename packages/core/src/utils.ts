import type { Transaction } from './types';

/** Convert Persian/Arabic-Indic digits to Latin digits. */
export const normalizeDigits = (input: string): string =>
  input
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/** Normalize a tracking code: Latin digits, strip non-alphanumerics, lowercase. */
export const normalizeTracking = (value: unknown): string =>
  normalizeDigits(String(value ?? '')).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

/** Amounts are whole rials: integer arithmetic, no float drift. */
export const toRial = (amount: number): number => Math.round(Math.abs(amount || 0));

export const amountOf = (t: Transaction): number => toRial(t.debit || t.credit);

export const sideOf = (t: Transaction): 'debit' | 'credit' | null =>
  t.debit > 0 ? 'debit' : t.credit > 0 ? 'credit' : null;

const dayNumber = (d: Date): number => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;

/** Calendar-day difference (DST/time-of-day safe). Invalid dates => Infinity. */
export const dateDiffInDays = (a: Date, b: Date): number => {
  if (!a || !b || isNaN(a.getTime()) || isNaN(b.getTime())) return Infinity;
  return Math.abs(Math.round(dayNumber(a) - dayNumber(b)));
};

export const byDateThenRow = (a: Transaction, b: Transaction): number =>
  a.date.getTime() - b.date.getTime() || a.row - b.row || a.id.localeCompare(b.id);
