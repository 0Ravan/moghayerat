import { randomUUID } from 'node:crypto';
import { reconcileTransactions, performAdvancedSumMatching } from '@moghayerat/core';
import type { Transaction, ReconciliationOptions, Match } from '@moghayerat/core';
import { pool, withOrg, audit } from './db';
import { config } from './config';

const toTx = (r: any): Transaction => {
  const [y, m, d] = r.date ? String(r.date).split('-').map(Number) : [NaN, NaN, NaN];
  return {
    id: r.id, date: r.date ? new Date(y, m - 1, d) : new Date(NaN), originalDate: r.original_date,
    description: r.description, debit: r.debit, credit: r.credit, row: r.row,
    tracking: r.tracking ?? undefined, isExcluded: r.is_excluded,
  };
};

/** Atomically claim the oldest queued session whose org is under its concurrency limit. */
export async function claimJob(): Promise<{ id: string; orgId: string } | null> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query("SELECT set_config('app.worker','on',true)");
    const r = await db.query(
      `SELECT s.id, s.org_id FROM sessions s
       JOIN organizations o ON o.id = s.org_id
       WHERE s.status = 'queued'
         AND (SELECT count(*) FROM sessions x WHERE x.org_id = s.org_id AND x.status = 'running') < o.max_concurrent_jobs
       ORDER BY s.created_at
       FOR UPDATE OF s SKIP LOCKED
       LIMIT 1`
    );
    if (!r.rowCount) { await db.query('COMMIT'); return null; }
    const { id, org_id } = r.rows[0];
    await db.query("UPDATE sessions SET status='running', started_at=now(), error=NULL WHERE id=$1", [id]);
    await db.query('COMMIT');
    return { id, orgId: org_id };
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}

export async function processJob(job: { id: string; orgId: string }) {
  try {
    await withOrg(job.orgId, async (db) => {
      const s = (await db.query('SELECT options FROM sessions WHERE id=$1', [job.id])).rows[0];
      const options: ReconciliationOptions & { useGroupMatching?: boolean } = s.options;

      // manual matches are kept across re-runs; their transactions leave the pool
      await db.query("DELETE FROM matches WHERE session_id=$1 AND source='auto'", [job.id]);
      const locked = await db.query('SELECT side, transaction_id FROM match_items WHERE session_id=$1', [job.id]);
      const lockedKey = new Set(locked.rows.map((r) => `${r.side}:${r.transaction_id}`));

      const rows = (await db.query('SELECT * FROM transactions WHERE session_id=$1', [job.id])).rows;
      const A = rows.filter((r) => r.side === 'A' && !lockedKey.has(`A:${r.id}`)).map(toTx);
      const B = rows.filter((r) => r.side === 'B' && !lockedKey.has(`B:${r.id}`)).map(toTx);

      const base = reconcileTransactions(A, B, options, {});
      const matches: Match[] = [...base.matched];
      if (options.useGroupMatching !== false) {
        const adv = performAdvancedSumMatching(base.unmatchedA, base.unmatchedB, options);
        matches.push(...adv.newMatches);
      }

      const BATCH = 5000;
      for (let i = 0; i < matches.length; i += BATCH) {
        const chunk = matches.slice(i, i + BATCH);
        const ids = chunk.map(() => randomUUID());
        await db.query(
          `INSERT INTO matches(id, org_id, session_id, type, source)
           SELECT i, $1, $2, t, 'auto' FROM unnest($3::uuid[], $4::text[]) AS x(i, t)`,
          [job.orgId, job.id, ids, chunk.map((m) => m.type)]
        );
        const mid: string[] = [], side: string[] = [], tid: string[] = [];
        chunk.forEach((m, k) => {
          const as = Array.isArray(m.a) ? m.a : [m.a];
          const bs = Array.isArray(m.b) ? m.b : [m.b];
          as.forEach((t) => { mid.push(ids[k]); side.push('A'); tid.push(t.id); });
          bs.forEach((t) => { mid.push(ids[k]); side.push('B'); tid.push(t.id); });
        });
        await db.query(
          `INSERT INTO match_items(org_id, match_id, session_id, side, transaction_id)
           SELECT $1, m, $2, s, t FROM unnest($3::uuid[], $4::text[], $5::text[]) AS x(m, s, t)`,
          [job.orgId, job.id, mid, side, tid]
        );
      }
      await db.query("UPDATE sessions SET status='done', finished_at=now(), version=version+1 WHERE id=$1", [job.id]);
      await audit(db, job.orgId, job.id, 'system', 'run.completed', { matches: matches.length });
    });
  } catch (e: any) {
    await withOrg(job.orgId, (db) =>
      db.query("UPDATE sessions SET status='failed', error=$2, finished_at=now() WHERE id=$1", [job.id, String(e?.message ?? e).slice(0, 500)])
    );
  }
}

export function startWorker(): () => void {
  let stopped = false;
  (async () => {
    while (!stopped) {
      try {
        const job = await claimJob();
        if (job) { await processJob(job); continue; }
      } catch (e) { console.error('worker error', e); }
      await new Promise((r) => setTimeout(r, config.workerPollMs));
    }
  })();
  return () => { stopped = true; };
}
