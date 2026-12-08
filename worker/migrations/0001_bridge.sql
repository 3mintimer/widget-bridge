CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  owner_hash TEXT NOT NULL UNIQUE,
  binding_hash TEXT NOT NULL UNIQUE,
  binding_version INTEGER NOT NULL DEFAULT 0,
  recipient_hash TEXT UNIQUE,
  writer_hash TEXT NOT NULL UNIQUE,
  writer_version INTEGER NOT NULL DEFAULT 0,
  widget TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX accounts_unpaired ON accounts(created_at) WHERE recipient_hash IS NULL AND binding_version = 0;

CREATE TABLE notifications (
  seq INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  delivery_id TEXT NOT NULL,
  title TEXT,
  description TEXT,
  deliver_until INTEGER NOT NULL,
  delete_after INTEGER NOT NULL,
  UNIQUE (account_id, event_key)
);

CREATE INDEX notifications_pending ON notifications(account_id, seq) WHERE description IS NOT NULL;
CREATE INDEX notifications_delivery ON notifications(account_id, delivery_id) WHERE description IS NOT NULL;
CREATE INDEX notifications_expiry ON notifications(delete_after);
CREATE INDEX notifications_text_expiry ON notifications(deliver_until) WHERE description IS NOT NULL;
