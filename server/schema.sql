CREATE TABLE IF NOT EXISTS workspaces (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
  version integer NOT NULL CHECK (version >= 1)
);
CREATE TABLE IF NOT EXISTS members (
  id text PRIMARY KEY,
  tenant_id text NOT NULL REFERENCES workspaces(id),
  email text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('manager','client')),
  password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  member_id text NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS projects (
  tenant_id text NOT NULL REFERENCES workspaces(id),
  id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id)
);
CREATE TABLE IF NOT EXISTS milestones (
  tenant_id text NOT NULL,
  id text NOT NULL,
  project_id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,project_id) REFERENCES projects(tenant_id,id)
);
CREATE TABLE IF NOT EXISTS deliverables (
  tenant_id text NOT NULL,
  id text NOT NULL,
  project_id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,project_id) REFERENCES projects(tenant_id,id)
);
CREATE TABLE IF NOT EXISTS requests (
  tenant_id text NOT NULL,
  id text NOT NULL,
  project_id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,project_id) REFERENCES projects(tenant_id,id)
);
CREATE TABLE IF NOT EXISTS comments (
  tenant_id text NOT NULL,
  id text NOT NULL,
  request_id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,request_id) REFERENCES requests(tenant_id,id)
);
CREATE TABLE IF NOT EXISTS activity (
  tenant_id text NOT NULL,
  id text NOT NULL,
  project_id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  PRIMARY KEY (tenant_id,id),
  FOREIGN KEY (tenant_id,project_id) REFERENCES projects(tenant_id,id)
);
