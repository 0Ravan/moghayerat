import pg from 'pg';
import { config } from './config';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

// bigint columns arrive as strings by default; rial amounts fit safely in a JS number.
pg.types.setTypeParser(20, (v) => Number(v));
// keep `date` columns as plain YYYY-MM-DD strings (no timezone shifting)
pg.types.setTypeParser(1082, (v) => v);

export type Db = pg.PoolClient;

/** Run `fn` in a transaction scoped to one organization (RLS enforced by Postgres). */
export async function withOrg<T>(orgId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

export const audit = (db: Db, orgId: string, sessionId: string | null, actor: string, action: string, detail?: unknown) =>
  db.query('INSERT INTO audit_log(org_id, session_id, actor, action, detail) VALUES ($1,$2,$3,$4,$5)', [
    orgId, sessionId, actor, action, detail ? JSON.stringify(detail) : null,
  ]);
