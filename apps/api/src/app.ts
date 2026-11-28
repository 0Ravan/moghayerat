import Fastify from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import { authenticate, requireWrite } from './auth';
import { withOrg, audit } from './db';
import { config } from './config';

const optionsSchema = z.object({
  matchType: z.enum(['cross', 'direct']).default('cross'),
  useDate: z.boolean().default(false),
  dateWindow: z.number().int().min(0).max(365).default(3),
  useTracking: z.boolean().default(false),
  groupingMode: z.enum(['monthly', 'daily']).default('monthly'),
  amountTolerance: z.number().int().min(0).max(1_000_000).default(0),
  trackingAmountTolerance: z.number().int().min(0).optional(),
  useGroupMatching: z.boolean().default(true),
});

const rowSchema = z.object({
  id: z.string().min(1).max(100),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  originalDate: z.string().max(50).default(''),
  description: z.string().max(2000).default(''),
  debit: z.number().int().min(0).default(0),
  credit: z.number().int().min(0).default(0),
  row: z.number().int().min(0),
  tracking: z.string().max(100).nullable().optional(),
  isExcluded: z.boolean().default(false),
});

const uuid = z.string().uuid();
const MAX_BATCH = 20_000;

export function buildApp() {
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test', bodyLimit: config.bodyLimitBytes });

  // Browser clients call the API cross-origin. CORS_ORIGINS=comma list (default: reflect nothing => same-origin only)
  app.register(cors, {
    origin: config.corsOrigins.length ? config.corsOrigins : false,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  app.get('/healthz', async () => ({ ok: true }));
  app.addHook('preHandler', async (req, reply) => {
    if (req.url === '/healthz' || req.method === 'OPTIONS') return;
    return authenticate(req, reply);
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'validation', issues: err.issues });
    if ((err as any).code === '23505') return reply.code(409).send({ error: 'conflict: already exists / already matched' });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    app.log.error(err);
    return reply.code(500).send({ error: 'internal error' });
  });

  const write = { preHandler: [requireWrite] };
  const httpError = (status: number, message: string) => Object.assign(new Error(message), { statusCode: status });

  // ---- sessions ----
  app.post('/sessions', write, async (req, reply) => {
    const body = z.object({ name: z.string().min(1).max(200), options: optionsSchema.default({}) }).parse(req.body);
    const p = req.principal!;
    const row = await withOrg(p.orgId, async (db) => {
      const r = await db.query(
        'INSERT INTO sessions(org_id, name, options, created_by) VALUES ($1,$2,$3,$4) RETURNING *',
        [p.orgId, body.name, JSON.stringify(body.options), p.userId]
      );
      await audit(db, p.orgId, r.rows[0].id, p.userId, 'session.created');
      return r.rows[0];
    });
    return reply.code(201).send(row);
  });

  app.get('/sessions', async (req) => {
    const p = req.principal!;
    return withOrg(p.orgId, async (db) =>
      (await db.query('SELECT * FROM sessions ORDER BY created_at DESC LIMIT 200')).rows);
  });

  app.get('/sessions/:id', async (req, reply) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    const r = await withOrg(p.orgId, async (db) => {
      const s = (await db.query('SELECT * FROM sessions WHERE id=$1', [id])).rows[0];
      if (!s) return null;
      const c = (await db.query(
        `SELECT
           (SELECT count(*) FROM transactions WHERE session_id=$1 AND side='A') AS rows_a,
           (SELECT count(*) FROM transactions WHERE session_id=$1 AND side='B') AS rows_b,
           (SELECT count(*) FROM matches WHERE session_id=$1) AS matches`, [id])).rows[0];
      return { ...s, counts: { rowsA: +c.rows_a, rowsB: +c.rows_b, matches: +c.matches } };
    });
    return r ?? reply.code(404).send({ error: 'not found' });
  });

  // ---- ingest ----
  app.post('/sessions/:id/transactions', write, async (req, reply) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    const body = z.object({ side: z.enum(['A', 'B']), rows: z.array(rowSchema).min(1).max(MAX_BATCH) }).parse(req.body);
    const out = await withOrg(p.orgId, async (db) => {
      const s = (await db.query('SELECT status FROM sessions WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!s) throw httpError(404, 'not found');
      if (s.status !== 'draft') throw httpError(409, 'session is not in draft state');
      const quota = (await db.query('SELECT max_rows_per_session AS q FROM organizations WHERE id=$1', [p.orgId])).rows[0].q;
      const have = +(await db.query('SELECT count(*) AS c FROM transactions WHERE session_id=$1', [id])).rows[0].c;
      if (have + body.rows.length > quota) throw httpError(413, `row quota exceeded (${quota})`);
      const R = body.rows;
      await db.query(
        `INSERT INTO transactions(org_id, session_id, side, id, date, original_date, description, debit, credit, row, tracking, is_excluded)
         SELECT $1, $2, $3, * FROM unnest($4::text[], $5::date[], $6::text[], $7::text[], $8::bigint[], $9::bigint[], $10::int[], $11::text[], $12::boolean[])`,
        [p.orgId, id, body.side, R.map((r) => r.id), R.map((r) => r.date ?? null), R.map((r) => r.originalDate),
         R.map((r) => r.description), R.map((r) => r.debit), R.map((r) => r.credit), R.map((r) => r.row), R.map((r) => r.tracking ?? null), R.map((r) => r.isExcluded)]
      );
      await audit(db, p.orgId, id, p.userId, 'transactions.added', { side: body.side, count: R.length });
      return { inserted: R.length };
    });
    return reply.code(201).send(out);
  });

  app.post('/sessions/:id/run', write, async (req, reply) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    await withOrg(p.orgId, async (db) => {
      const r = await db.query(
        `UPDATE sessions SET status='queued', error=NULL, version=version+1
         WHERE id=$1 AND status IN ('draft','done','failed') RETURNING id`, [id]);
      if (!r.rowCount) throw httpError(409, 'session not found or already queued/running');
      await audit(db, p.orgId, id, p.userId, 'run.queued');
    });
    return reply.code(202).send({ status: 'queued' });
  });

  // ---- results ----
  app.get('/sessions/:id/result', async (req) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    const q = z.object({
      section: z.enum(['matches', 'unmatchedA', 'unmatchedB']).default('matches'),
      limit: z.coerce.number().int().min(1).max(1000).default(100),
      offset: z.coerce.number().int().min(0).default(0),
    }).parse(req.query);
    return withOrg(p.orgId, async (db) => {
      const s = (await db.query('SELECT status, version FROM sessions WHERE id=$1', [id])).rows[0];
      if (!s) throw httpError(404, 'not found');
      if (q.section === 'matches') {
        const rows = (await db.query(
          `SELECT m.id, m.type, m.source,
             json_agg(json_build_object('side', t.side, 'id', t.id, 'date', t.date, 'description', t.description,
               'debit', t.debit, 'credit', t.credit, 'row', t.row) ORDER BY t.side, t.row) AS items
           FROM (SELECT * FROM matches WHERE session_id=$1 ORDER BY created_at, id LIMIT $2 OFFSET $3) m
           JOIN match_items mi ON mi.match_id = m.id
           JOIN transactions t ON t.session_id = mi.session_id AND t.side = mi.side AND t.id = mi.transaction_id
           GROUP BY m.id, m.type, m.source, m.created_at ORDER BY m.created_at, m.id`,
          [id, q.limit, q.offset])).rows;
        const total = +(await db.query('SELECT count(*) AS c FROM matches WHERE session_id=$1', [id])).rows[0].c;
        return { status: s.status, version: s.version, total, items: rows };
      }
      const side = q.section === 'unmatchedA' ? 'A' : 'B';
      const where = `t.session_id=$1 AND t.side=$2 AND NOT EXISTS (
        SELECT 1 FROM match_items mi WHERE mi.session_id=t.session_id AND mi.side=t.side AND mi.transaction_id=t.id)`;
      const rows = (await db.query(`SELECT t.* FROM transactions t WHERE ${where} ORDER BY t.date, t.row LIMIT $3 OFFSET $4`,
        [id, side, q.limit, q.offset])).rows;
      const total = +(await db.query(`SELECT count(*) AS c FROM transactions t WHERE ${where}`, [id, side])).rows[0].c;
      return { status: s.status, version: s.version, total, items: rows };
    });
  });

  // ---- manual changes: optimistic locking via session.version ----
  const bump = async (db: any, id: string, version: number) => {
    const r = await db.query(
      "UPDATE sessions SET version=version+1 WHERE id=$1 AND version=$2 AND status='done' RETURNING version", [id, version]);
    if (!r.rowCount) throw httpError(409, 'version conflict or session not finished: reload and retry');
    return r.rows[0].version as number;
  };

  app.post('/sessions/:id/matches', write, async (req, reply) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    const body = z.object({
      version: z.number().int(), a: z.array(z.string()).max(50), b: z.array(z.string()).max(50),
    }).refine((x) => x.a.length + x.b.length >= 2 && x.a.length > 0 && x.b.length > 0, 'need at least one item per side').parse(req.body);
    const out = await withOrg(p.orgId, async (db) => {
      const version = await bump(db, id, body.version);
      const cnt = await db.query(
        `SELECT side, count(*) c FROM transactions WHERE session_id=$1 AND
           ((side='A' AND id = ANY($2)) OR (side='B' AND id = ANY($3))) GROUP BY side`, [id, body.a, body.b]);
      const got = Object.fromEntries(cnt.rows.map((r) => [r.side, +r.c]));
      if ((got.A ?? 0) !== new Set(body.a).size || (got.B ?? 0) !== new Set(body.b).size) throw httpError(400, 'unknown transaction id');
      const type = body.a.length === 1 && body.b.length === 1 ? 'one-to-one'
        : body.a.length === 1 ? 'one-to-many' : body.b.length === 1 ? 'many-to-one' : 'many-to-many';
      const m = (await db.query(
        "INSERT INTO matches(org_id, session_id, type, source, created_by) VALUES ($1,$2,$3,'manual',$4) RETURNING id", [p.orgId, id, type, p.userId])).rows[0];
      // unique (session, side, tx) => 23505 -> 409 if any item is already matched
      await db.query(
        `INSERT INTO match_items(org_id, match_id, session_id, side, transaction_id)
         SELECT $1, $2, $3, s, t FROM unnest($4::text[], $5::text[]) AS x(s, t)`,
        [p.orgId, m.id, id, [...body.a.map(() => 'A'), ...body.b.map(() => 'B')], [...body.a, ...body.b]]);
      await audit(db, p.orgId, id, p.userId, 'match.manual_created', { matchId: m.id, a: body.a, b: body.b });
      return { id: m.id, type, version };
    });
    return reply.code(201).send(out);
  });

  app.delete('/sessions/:id/matches/:matchId', write, async (req) => {
    const p = req.principal!;
    const id = uuid.parse((req.params as any).id);
    const matchId = uuid.parse((req.params as any).matchId);
    const { version } = z.object({ version: z.coerce.number().int() }).parse(req.query);
    return withOrg(p.orgId, async (db) => {
      const v = await bump(db, id, version);
      const r = await db.query('DELETE FROM matches WHERE id=$1 AND session_id=$2 RETURNING id', [matchId, id]);
      if (!r.rowCount) throw httpError(404, 'match not found');
      await audit(db, p.orgId, id, p.userId, 'match.deleted', { matchId });
      return { version: v };
    });
  });

  app.get('/audit', async (req) => {
    const p = req.principal!;
    const q = z.object({ sessionId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }).parse(req.query);
    return withOrg(p.orgId, async (db) =>
      (await db.query(
        `SELECT id, session_id, actor, action, detail, at FROM audit_log
         WHERE ($1::uuid IS NULL OR session_id=$1) ORDER BY id DESC LIMIT $2`, [q.sessionId ?? null, q.limit])).rows);
  });

  return app;
}
