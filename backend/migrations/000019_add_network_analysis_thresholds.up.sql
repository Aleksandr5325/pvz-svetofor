ALTER TABLE network_settings
    ADD COLUMN low_load_percent INTEGER NOT NULL DEFAULT 50
        CHECK (low_load_percent BETWEEN 0 AND 100),
    ADD COLUMN min_overlap_percent INTEGER NOT NULL DEFAULT 60
        CHECK (min_overlap_percent BETWEEN 0 AND 100);