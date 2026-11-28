-- Multi-tenant schema. Every tenant table carries org_id and is protected by Row Level Security.
CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text UNIQUE NOT NULL,
  name text,
  max_rows_per_session integer NOT NULL DEFAULT 200000,
  max_concurrent_jobs integer NOT NULL DEFAULT 2,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id),
  name text NOT NULL,
  options jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','queued','running','done','failed')),
  error text,
  version integer NOT NULL DEFAULT 1,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS sessions_org_idx ON sessions(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sessions_queue_idx ON sessions(status, created_at) WHERE status IN ('queued','running');

CREATE TABLE IF NOT EXISTS transactions (
  org_id uuid NOT NULL REFERENCES organizations(id),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  id text NOT NULL,
  side char(1) NOT NULL CHECK (side IN ('A','B')),
  date date,
  original_date text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  debit bigint NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit bigint NOT NULL DEFAULT 0 CHECK (credit >= 0),
  row integer NOT NULL,
  tracking text,
  is_excluded boolean NOT NULL DEFAULT false,
  PRIMARY KEY (session_id, side, id)
);
CREATE INDEX IF NOT EXISTS transactions_org_idx ON transactions(org_id);

CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES organizations(id),
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  type text NOT NULL,
  source text NOT NULL DEFAULT 'auto' CHECK (source IN ('auto','manual')),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS matches_session_idx ON matches(session_id);

CREATE TABLE IF NOT EXISTS match_items (
  org_id uuid NOT NULL REFERENCES organizations(id),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  side char(1) NOT NULL,
  transaction_id text NOT NULL,
  -- a transaction can belong to at most one match
  UNIQUE (session_id, side, transaction_id)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id),
  session_id uuid,
  actor text NOT NULL,
  action text NOT NULL,
  detail jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_org_idx ON audit_log(org_id, at DESC);

-- Row Level Security: a connection can only see rows of the org set via app.org_id.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sessions','transactions','matches','match_items','audit_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = NULLIF(current_setting('app.org_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;

-- The background worker needs to see queued jobs of every org. It opts in explicitly per transaction.
DROP POLICY IF EXISTS worker_access ON sessions;
CREATE POLICY worker_access ON sessions
  USING (current_setting('app.worker', true) = 'on')
  WITH CHECK (current_setting('app.worker', true) = 'on');
