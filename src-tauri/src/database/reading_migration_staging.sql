-- This staging journal has no write path to documents or an active epoch.
CREATE TABLE reading_migration_runs (
    owner TEXT NOT NULL,
    generation TEXT NOT NULL,
    manifest TEXT NOT NULL,
    cursor INTEGER NOT NULL DEFAULT 0 CHECK (cursor >= 0),
    PRIMARY KEY (owner, generation)
);
CREATE TABLE reading_migration_rows (
    owner TEXT NOT NULL,
    generation TEXT NOT NULL,
    ordinal INTEGER NOT NULL CHECK (ordinal > 0),
    document TEXT NOT NULL,
    raw_snapshot TEXT NOT NULL,
    raw_sha256 TEXT NOT NULL,
    seed TEXT NOT NULL,
    PRIMARY KEY (owner, generation, ordinal),
    UNIQUE (owner, generation, document),
    FOREIGN KEY (owner, generation) REFERENCES reading_migration_runs(owner, generation) ON DELETE CASCADE
);

-- The command receipt and the last successfully captured document anchor
-- advance together. Undo is deliberately not a position write.
CREATE TABLE reading_checkpoints (
    owner TEXT NOT NULL,
    document TEXT NOT NULL,
    generation TEXT NOT NULL,
    request TEXT NOT NULL,
    revision TEXT NOT NULL,
    position TEXT NOT NULL,
    PRIMARY KEY (owner, document, generation)
);
