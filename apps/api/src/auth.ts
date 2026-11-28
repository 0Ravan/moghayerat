import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { FastifyRequest, FastifyReply } from 'fastify';
import { config } from './config';
import { pool } from './db';

export type Role = 'admin' | 'accountant' | 'viewer';
export interface Principal { userId: string; orgId: string; role: Role }

declare module 'fastify' { interface FastifyRequest { principal?: Principal } }

const jwks = config.jwksUrl ? createRemoteJWKSet(new URL(config.jwksUrl)) : null;

const mapRole = (r: unknown): Role => {
  const s = String(r ?? '').toLowerCase();
  if (s.includes('admin')) return 'admin';
  if (s.includes('viewer') || s.includes('readonly')) return 'viewer';
  return 'accountant';
};

async function verify(token: string): Promise<JWTPayload> {
  const opts = config.jwtIssuer ? { issuer: config.jwtIssuer } : {};
  if (jwks) return (await jwtVerify(token, jwks, opts)).payload;
  if (config.jwtSecret) return (await jwtVerify(token, new TextEncoder().encode(config.jwtSecret), opts)).payload;
  throw new Error('No JWKS_URL or JWT_SECRET configured');
}

/** Maps an external org id (Clerk org) to our internal org uuid, creating it on first use. */
async function resolveOrg(externalId: string): Promise<string> {
  const r = await pool.query(
    `INSERT INTO organizations(external_id) VALUES ($1)
     ON CONFLICT (external_id) DO UPDATE SET external_id = EXCLUDED.external_id RETURNING id`,
    [externalId]
  );
  return r.rows[0].id;
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return reply.code(401).send({ error: 'unauthorized' });
  try {
    const p = await verify(h.slice(7));
    const ext = (p as any).org_id ?? (p as any).o?.id;
    if (!p.sub || !ext) return reply.code(403).send({ error: 'token has no organization' });
    const role = (p as any).org_role ?? (p as any).o?.rol;
    req.principal = { userId: String(p.sub), orgId: await resolveOrg(String(ext)), role: mapRole(role) };
  } catch {
    return reply.code(401).send({ error: 'invalid token' });
  }
}

const canWrite = (r: Role) => r === 'admin' || r === 'accountant';
export const requireWrite = async (req: FastifyRequest, reply: FastifyReply) => {
  if (!req.principal || !canWrite(req.principal.role)) return reply.code(403).send({ error: 'read-only role' });
};
