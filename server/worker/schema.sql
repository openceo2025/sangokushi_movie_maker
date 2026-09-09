CREATE TABLE IF NOT EXISTS projects (
  id         TEXT PRIMARY KEY,
  owner      TEXT NOT NULL,
  title      TEXT,
  data       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_owner ON projects (owner);
CREATE INDEX IF NOT EXISTS idx_projects_created ON projects (created_at);
