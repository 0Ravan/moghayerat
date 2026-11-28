import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { SignJWT } from 'jose';

// End-to-end: the real frontend client (src/services/apiClient.ts) against the real API, worker and Postgres.
const SUPER = process.env.TEST_PG_SUPERUSER_URL ?? 'postgres://postgres:pg@localhost:5433/postgres';
const DB = 'moghayerat_e2e';
const SECRET = 'e2e-secret-e2e-secret-e2e-secret-xx';
let app: any, stopWorker: () => void, pool: any, client: any, base: string;

const token = () =>
  new SignJWT({ org_id: 'orgE2E', org_role: 'org:admin' }).setProtectedHeader({ alg: 'HS256' })
    .setSubject('u1').setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(SECRET));

const T = (id: string, o: any) => ({
  id, date: new Date(2024, 2, 1), originalDate: '1402/12/11', description: 'd' + id, debit: 0, credit: 0,
  row: Number(id.slice(1)), ...o,
});

beforeAll(async () => {
  const su = new pg.Client({ connectionString: SUPER }); await su.connect();
  await su.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`); await su.query(`CREATE DATABASE ${DB}`);
  await su.query(`DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='app_test') THEN CREATE ROLE app_test LOGIN PASSWORD 'app' NOSUPERUSER; END IF; END $$`);
  await su.end();
  const owner = new URL(SUPER); owner.pathname = `/${DB}`;
  const appUrl = new URL(owner); appUrl.username = 'app_test'; appUrl.password = 'app';
  Object.assign(process.env, {
    MIGRATION_DATABASE_URL: owner.toString(), DATABASE_URL: appUrl.toString(), APP_DB_ROLE: 'app_test',
    JWT_SECRET: SECRET, NODE_ENV: 'test', CORS_ORIGINS: 'http://localhost:5173', WORKER_POLL_MS: '100',
  });
  await (await import('../src/migrate')).migrate(owner.toString());
  app = (await import('../src/app')).buildApp();
  await app.listen({ port: 0, host: '127.0.0.1' });
  base = `http://127.0.0.1:${app.server.address().port}`;
  stopWorker = (await import('../src/worker')).startWorker();
  pool = (await import('../src/db')).pool;
  client = await import('../../../src/services/apiClient');
  client.setApiUrl(base);
});
afterAll(async () => { stopWorker?.(); await app?.close(); await pool?.end(); });

describe('frontend client <-> API', () => {
  it('reconciles through the server and rebuilds a UI-ready result', async () => {
    const A = [T('r1', { debit: 1000, tracking: 'x' }), T('r2', { debit: 500, isExcluded: true }), T('r3', { debit: 77 }), T('r4', { debit: 5 })];
    const B = [T('r1', { credit: 1000 }), T('r2', { credit: 500 }), T('r3', { credit: 78 }), T('r4', { credit: 5 })];
    const options = { matchType: 'cross', useDate: true, dateWindow: 2, useTracking: false, groupingMode: 'monthly' };
    const res = await client.reconcileOnServer(A, B, options, {}, async () => token(), 'e2e');
    const pairs = res.matched.map((m: any) => `${m.a.id}-${m.b.id}`).sort();
    expect(pairs).toEqual(['r1-r1', 'r4-r4']);
    // excluded r2 is never matched but is still listed as unmatched; local objects are reused (UI fields intact)
    expect(res.unmatchedA.map((t: any) => t.id).sort()).toEqual(['r2', 'r3']);
    expect(res.unmatchedA.find((t: any) => t.id === 'r2')).toBe(A[1]);
    expect(res.unmatchedB.map((t: any) => t.id).sort()).toEqual(['r2', 'r3']);
  });

  it('reports a clear message when the token has no organization', async () => {
    const noOrg = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('u').setExpirationTime('1h')
      .sign(new TextEncoder().encode(SECRET));
    await expect(client.reconcileOnServer([T('r1', { debit: 1 })], [T('r1', { credit: 1 })], { matchType: 'cross' }, {}, async () => noOrg))
      .rejects.toThrow(/سازمان/);
  });

  it('reports unreachable server as status 0 (so the UI falls back to local processing)', async () => {
    client.setApiUrl('http://127.0.0.1:1');
    await expect(client.reconcileOnServer([], [], { matchType: 'cross' }, {}, async () => token())).rejects.toMatchObject({ status: 0 });
    client.setApiUrl(base);
  });

  it('answers CORS preflight for the configured origin only', async () => {
    const ok = await fetch(`${base}/sessions`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const bad = await fetch(`${base}/sessions`, { method: 'OPTIONS', headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' } });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });
});
