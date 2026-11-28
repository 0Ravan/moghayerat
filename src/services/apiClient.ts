import type {
  Transaction, ReconciliationOptions, ReconciliationResult, BalanceInfo, Match,
} from '@moghayerat/core';

let API_URL: string | undefined = ((import.meta as any).env?.VITE_API_URL || '').replace(/\/$/, '') || undefined;

/** Server mode is on when VITE_API_URL is configured; otherwise everything runs in the browser. */
export const isServerMode = !!API_URL;

/** Override the API base URL at runtime (used by tests). */
export const setApiUrl = (url: string | undefined) => { API_URL = url?.replace(/\/$/, ''); };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type GetToken = () => Promise<string | null>;

const ymd = (d: Date): string | null => {
  if (!d || isNaN(d.getTime())) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const toRow = (t: Transaction) => ({
  id: t.id,
  date: ymd(t.date),
  originalDate: String(t.originalDate ?? '').slice(0, 50),
  description: String(t.description ?? '').slice(0, 2000),
  debit: Math.round(t.debit || 0),
  credit: Math.round(t.credit || 0),
  row: t.row,
  tracking: t.tracking ? String(t.tracking).slice(0, 100) : null,
  isExcluded: !!t.isExcluded,
});

async function request<T>(getToken: GetToken, method: string, path: string, body?: unknown): Promise<T> {
  const token = await getToken();
  if (!token) throw new ApiError(401, 'نشست کاربری معتبر نیست؛ دوباره وارد شوید.');
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        Authorization: `Bearer ${token}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'ارتباط با سرور برقرار نشد.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      res.status === 403 && /organization/.test(data.error ?? '')
        ? 'برای استفاده از سرور باید یک «سازمان» فعال در حساب کاربری انتخاب شده باشد.'
        : res.status === 413
          ? 'تعداد ردیف‌ها از سقف مجاز سازمان بیشتر است.'
          : data.error || res.statusText;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

const BATCH = 10_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Rebuild a ReconciliationResult from server data, reusing the local Transaction objects (keeps all UI fields). */
export function buildResult(
  A: Transaction[], B: Transaction[],
  matches: { type: string; items: { side: 'A' | 'B'; id: string }[] }[],
  unmatchedAIds: string[], unmatchedBIds: string[], balances: BalanceInfo
): ReconciliationResult {
  const mapA = new Map(A.map((t) => [t.id, t]));
  const mapB = new Map(B.map((t) => [t.id, t]));
  const matched: Match[] = [];
  for (const m of matches) {
    const a = m.items.filter((i) => i.side === 'A').map((i) => mapA.get(i.id)!).filter(Boolean);
    const b = m.items.filter((i) => i.side === 'B').map((i) => mapB.get(i.id)!).filter(Boolean);
    if (!a.length || !b.length) continue;
    if (m.type === 'one-to-one' && a.length === 1 && b.length === 1) matched.push({ type: 'one-to-one', a: a[0], b: b[0] });
    else matched.push({ type: m.type as any, a, b });
  }
  const byDate = (x: Transaction, y: Transaction) => x.date.getTime() - y.date.getTime();
  return {
    matched,
    unmatchedA: unmatchedAIds.map((id) => mapA.get(id)!).filter(Boolean).sort(byDate),
    unmatchedB: unmatchedBIds.map((id) => mapB.get(id)!).filter(Boolean).sort(byDate),
    balances,
  };
}

async function fetchAll<T>(getToken: GetToken, sessionId: string, section: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const r = await request<{ total: number; items: T[] }>(getToken, 'GET', `/sessions/${sessionId}/result?section=${section}&limit=1000&offset=${offset}`);
    out.push(...r.items);
    if (offset + 1000 >= r.total || r.items.length === 0) return out;
  }
}

export async function reconcileOnServer(
  A: Transaction[], B: Transaction[], options: ReconciliationOptions, balances: BalanceInfo,
  getToken: GetToken, name = 'مغایرت‌گیری'
): Promise<ReconciliationResult> {
  const session = await request<{ id: string }>(getToken, 'POST', '/sessions', {
    name,
    // The UI has its own "advanced matching" step, so the server does not run group matching automatically.
    options: { ...options, useGroupMatching: false },
  });
  for (const [side, list] of [['A', A], ['B', B]] as const) {
    for (let i = 0; i < list.length; i += BATCH) {
      await request(getToken, 'POST', `/sessions/${session.id}/transactions`, { side, rows: list.slice(i, i + BATCH).map(toRow) });
    }
  }
  await request(getToken, 'POST', `/sessions/${session.id}/run`, {});

  const deadline = Date.now() + 10 * 60_000;
  for (let delay = 500; ; delay = Math.min(delay * 1.5, 3000)) {
    const s = await request<{ status: string; error?: string }>(getToken, 'GET', `/sessions/${session.id}`);
    if (s.status === 'done') break;
    if (s.status === 'failed') throw new ApiError(500, s.error || 'پردازش در سرور ناموفق بود.');
    if (Date.now() > deadline) throw new ApiError(504, 'زمان پردازش در سرور بیش از حد طول کشید.');
    await sleep(delay);
  }

  const [matches, ua, ub] = await Promise.all([
    fetchAll<{ type: string; items: { side: 'A' | 'B'; id: string }[] }>(getToken, session.id, 'matches'),
    fetchAll<{ id: string }>(getToken, session.id, 'unmatchedA'),
    fetchAll<{ id: string }>(getToken, session.id, 'unmatchedB'),
  ]);
  return buildResult(A, B, matches, ua.map((t) => t.id), ub.map((t) => t.id), balances);
}
