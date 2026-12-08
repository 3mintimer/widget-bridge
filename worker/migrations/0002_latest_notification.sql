ALTER TABLE accounts ADD COLUMN last_publish_at INTEGER;
ALTER TABLE accounts ADD COLUMN last_notification_at INTEGER;

-- Keep the latest outstanding event and retain old IDs for idempotency.
UPDATE notifications
SET title = NULL, description = NULL
WHERE description IS NOT NULL AND seq NOT IN (
  SELECT MAX(seq) FROM notifications WHERE description IS NOT NULL GROUP BY account_id
);

CREATE TRIGGER replace_pending_notification
AFTER INSERT ON notifications
WHEN NEW.description IS NOT NULL
BEGIN
  UPDATE notifications SET title = NULL, description = NULL
  WHERE account_id = NEW.account_id AND seq <> NEW.seq AND description IS NOT NULL;
END;
