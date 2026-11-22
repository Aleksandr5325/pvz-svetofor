CREATE TABLE regions (
    code TEXT PRIMARY KEY CHECK (code ~ '^[a-z0-9_-]{2,50}$'),
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
    closed_on DATE
);
