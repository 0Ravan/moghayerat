export const config = {
  port: Number(process.env.PORT ?? 8080),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/moghayerat',
  /** Owner/migration connection (bypasses nothing, but may create roles/tables). Falls back to databaseUrl. */
  migrationUrl: process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgres://app:app@localhost:5432/moghayerat',
  /** Clerk (or any OIDC) JWKS endpoint. */
  jwksUrl: process.env.JWKS_URL,
  /** HS256 secret for self-host / dev. Ignored if JWKS_URL is set. */
  jwtSecret: process.env.JWT_SECRET,
  jwtIssuer: process.env.JWT_ISSUER,
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean),
  workerEnabled: process.env.WORKER_ENABLED !== 'false',
  workerPollMs: Number(process.env.WORKER_POLL_MS ?? 1000),
  bodyLimitBytes: Number(process.env.BODY_LIMIT_BYTES ?? 50 * 1024 * 1024),
};
