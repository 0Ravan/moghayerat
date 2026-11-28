import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { SignJWT } from 'jose';

const SUPER = process.env.TEST_PG_SUPERUSER_URL ?? 'postgres://postgres:pg@localhost:5433/postgres';
const DB = 'moghayerat_test';
const SECRET = 'test-secret-test-secret-test-secret';
let app: any, claimJob: any, processJob: any, pool: any, withOrg: any;

const token = (org: string, role = 'org:admin', sub = 'user1') =>
  new SignJWT({ org_id: org, org_role: role }).setProtectedHeader({ alg: 'HS256' }).setSubject(sub)
    .setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(SECRET));

const call = async (method: string, url: string, org: string, body?: unknown, role?: string) => {
  const res = await app.inject({ method, url, payload: body as any, headers: { authorization: `Bearer ${await token(org, role)}` } });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
};

const row = (id: string, o: any) => ({ id, row: Number(id.slice(1)), date: '2024-03-01', description: '', debit: 0, credit: 0, ...o });
const runPending = async () => { const j = await claimJob(); if (j) await processJob(j); return j; };

beforeAll(async () => {
  const su = new pg.Client({ connectionString: SUPER });
  await su.connect();
  await su.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
  await su.query(`CREATE DATABASE ${DB}`);
  await su.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='app_test') THEN CREATE ROLE app_test LOGIN PASSWORD 'app' NOSUPERUSER; END IF; END $$`);
  await su.end();
  const base = new URL(SUPER); base.pathname = `/${DB}`;
  process.env.MIGRATION_DATABASE_URL = base.toString();
  const appUrl = new URL(base); appUrl.username = 'app_test'; appUrl.password = 'app';
  process.env.DATABASE_URL = appUrl.toString();
  process.env.JWT_SECRET = SECRET;
  process.env.NODE_ENV = 'test';
  const { migrate } = await import('../src/migrate');
  await migrate(base.toString());
  const owner = new pg.Client({ connectionString: base.toString() });
  await owner.connect();
  await owner.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_test');
  await owner.query('GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_test');
  await owner.end();
  ({ buildApp: (global as any).__b } = await import('../src/app') as any);
  app = (await import('../src/app')).buildApp();
  ({ claimJob, processJob } = await import('../src/worker'));
  ({ pool, withOrg } = await import('../src/db'));
});
afterAll(async () => { await app?.close(); await pool?.end(); });

describe('API', () => {
  let sid: string, version: number;

  it('rejects unauthenticated requests', async () => {
    expect((await app.inject({ method: 'GET', url: '/sessions' })).statusCode).toBe(401);
  });

  it('runs a full reconciliation', async () => {
    const created = await call('POST', '/sessions', 'orgA', { name: 'mar', options: { matchType: 'cross' } });
    expect(created.status).toBe(201);
    sid = created.body.id;
    await call('POST', `/sessions/${sid}/transactions`, 'orgA', { side: 'A', rows: [
      row('r1', { debit: 1000 }), row('r2', { debit: 500 }), row('r3', { debit: 300 }), row('r4', { debit: 42 }), row('r5', { debit: 7 }) ] });
    const b = await call('POST', `/sessions/${sid}/transactions`, 'orgA', { side: 'B', rows: [
      row('r1', { credit: 1000 }), row('r2', { credit: 200 }), row('r3', { credit: 300 }), row('r4', { credit: 43 }), row('r5', { credit: 9 }) ] });
    expect(b.status).toBe(201);
    expect((await call('POST', `/sessions/${sid}/run`, 'orgA')).status).toBe(202);
    expect((await call('POST', `/sessions/${sid}/run`, 'orgA')).status).toBe(409); // already queued
    expect(await runPending()).toBeTruthy();
    const s = await call('GET', `/sessions/${sid}`, 'orgA');
    expect(s.body.status).toBe('done');
    version = s.body.version;
    const m = await call('GET', `/sessions/${sid}/result?section=matches`, 'orgA');
    // r1 (1000), r3 (300) one-to-one; r2(500) ↔ nothing exact; 
    expect(m.body.total).toBe(2);
    const ua = await call('GET', `/sessions/${sid}/result?section=unmatchedA`, 'orgA');
    expect(ua.body.items.map((t: any) => t.id).sort()).toEqual(['r2', 'r4', 'r5']);
  });

  it('isolates tenants (API and raw RLS)', async () => {
    expect((await call('GET', `/sessions/${sid}`, 'orgB')).status).toBe(404);
    expect((await call('GET', '/sessions', 'orgB')).body).toEqual([]);
    const { orgId } = (await pool.query('SELECT id AS "orgId" FROM organizations ORDER BY created_at LIMIT 1')).rows[0];
    const other = (await pool.query("SELECT id FROM organizations WHERE external_id='orgB'")).rows[0]?.id;
    const seen = await withOrg(other, (db: any) => db.query('SELECT count(*) c FROM transactions'));
    expect(+seen.rows[0].c).toBe(0);
    const none = await pool.query('SELECT count(*) c FROM transactions'); // no org context
    expect(+none.rows[0].c).toBe(0);
    expect(orgId).toBeTruthy();
  });

  it('blocks read-only roles from writing', async () => {
    const r = await call('POST', '/sessions', 'orgA', { name: 'x' }, 'org:viewer');
    expect(r.status).toBe(403);
    expect((await call('GET', '/sessions', 'orgA', undefined, 'org:viewer')).status).toBe(200);
  });

  it('uses optimistic locking for manual matches', async () => {
    const ok = await call('POST', `/sessions/${sid}/matches`, 'orgA', { version, a: ['r4'], b: ['r4'] });
    expect(ok.status).toBe(201);
    const stale = await call('POST', `/sessions/${sid}/matches`, 'orgA', { version, a: ['r5'], b: ['r5'] });
    expect(stale.status).toBe(409);
    const dup = await call('POST', `/sessions/${sid}/matches`, 'orgA', { version: ok.body.version, a: ['r4'], b: ['r5'] });
    expect(dup.status).toBe(409); // r4/A already matched
    const audit = await call('GET', `/audit?sessionId=${sid}`, 'orgA');
    expect(audit.body.map((a: any) => a.action)).toContain('match.manual_created');
  });

  it('keeps manual matches on re-run', async () => {
    expect((await call('POST', `/sessions/${sid}/run`, 'orgA')).status).toBe(202);
    await runPending();
    const m = await call('GET', `/sessions/${sid}/result?section=matches`, 'orgA');
    expect(m.body.items.filter((i: any) => i.source === 'manual')).toHaveLength(1);
  });

  it('enforces per-org concurrency and quotas', async () => {
    await pool.query("SELECT 1");
    const { id: oid } = (await pool.query("SELECT id FROM organizations WHERE external_id='orgB'")).rows[0] ?? (await call('POST', '/sessions', 'orgB', { name: 'q' }), (await pool.query("SELECT id FROM organizations WHERE external_id='orgB'")).rows[0]);
    const owner = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL }); await owner.connect();
    await owner.query('UPDATE organizations SET max_rows_per_session=3 WHERE id=$1', [oid]); await owner.end();
    const s = (await call('POST', '/sessions', 'orgB', { name: 'quota' })).body.id;
    const big = await call('POST', `/sessions/${s}/transactions`, 'orgB', { side: 'A', rows: [1, 2, 3, 4].map((i) => row('q' + i, { debit: i })) });
    expect(big.status).toBe(413);
  });
});
