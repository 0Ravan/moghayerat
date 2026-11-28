import pg from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config';

export async function migrate(url = config.migrationUrl) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, at timestamptz DEFAULT now())');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [f]);
      if (done.rowCount) continue;
      await client.query('BEGIN');
      await client.query(readFileSync(join(dir, f), 'utf8'));
      await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
      await client.query('COMMIT');
      console.log('applied', f);
    }
    // The runtime role must NOT be a superuser/owner-bypass role, otherwise Row Level Security is skipped.
    const role = process.env.APP_DB_ROLE;
    if (role) {
      const q = (x: string) => '"' + x.replace(/"/g, '""') + '"';
      await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${q(role)}`);
      await client.query(`GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${q(role)}`);
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('migrate.ts')) migrate().catch((e) => { console.error(e); process.exit(1); });
