ALTER TABLE accounts ADD COLUMN show_images INTEGER NOT NULL DEFAULT 1 CHECK (show_images IN (0, 1));
