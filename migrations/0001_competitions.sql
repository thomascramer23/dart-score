CREATE TABLE IF NOT EXISTS competitions (
  code TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS results (
  code TEXT NOT NULL REFERENCES competitions(code),
  id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  game TEXT,
  PRIMARY KEY (code, id)
);
