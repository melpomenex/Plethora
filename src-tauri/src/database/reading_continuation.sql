-- No owner is enabled on schema upgrade. Counters are decimal strings because
-- unsigned Lamport values can exceed the signed SQLite INTEGER range.
CREATE TABLE reading_owners (
    owner TEXT PRIMARY KEY NOT NULL,
    epoch INTEGER NOT NULL DEFAULT 1 CHECK(epoch IN (1,2)),
    writable INTEGER NOT NULL DEFAULT 0 CHECK(writable IN (0,1) AND (writable=0 OR epoch=2)),
    actor TEXT NOT NULL,
    clock TEXT NOT NULL DEFAULT '0',
    sequence TEXT NOT NULL DEFAULT '0',
    migration_cursor TEXT,
    checksum TEXT
);
CREATE TABLE reading_projection (
    owner TEXT NOT NULL REFERENCES reading_owners(owner),
    document TEXT NOT NULL,
    generation TEXT NOT NULL,
    state TEXT NOT NULL,
    heads TEXT NOT NULL,
    ticket TEXT NOT NULL,
    release_ms INTEGER,
    deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
    private INTEGER NOT NULL DEFAULT 1 CHECK(private IN (0,1)),
    PRIMARY KEY(owner,document,generation)
);
CREATE INDEX reading_release ON reading_projection(owner,release_ms) WHERE deleted=0;
CREATE UNIQUE INDEX reading_live ON reading_projection(owner,document) WHERE deleted=0;
CREATE TABLE reading_operations (
    owner TEXT NOT NULL,
    actor TEXT NOT NULL,
    sequence TEXT NOT NULL,
    document TEXT NOT NULL,
    generation TEXT NOT NULL,
    payload TEXT NOT NULL,
    pending INTEGER NOT NULL CHECK(pending IN (0,1)),
    queued INTEGER NOT NULL CHECK(queued IN (0,1)),
    PRIMARY KEY(owner,actor,sequence)
);
CREATE INDEX reading_history ON reading_operations(owner,document,generation,pending);
CREATE INDEX reading_outbox ON reading_operations(owner,queued) WHERE queued=1;
CREATE TABLE reading_receipts (
    owner TEXT NOT NULL,
    request TEXT NOT NULL,
    command TEXT NOT NULL,
    result TEXT NOT NULL,
    activation TEXT,
    PRIMARY KEY(owner,request),
    UNIQUE(owner,activation)
);
CREATE TABLE reading_scopes (
    owner TEXT NOT NULL,
    scope TEXT NOT NULL,
    phase TEXT NOT NULL CHECK(phase IN ('R','F','P')),
    session TEXT,
    PRIMARY KEY(owner,scope)
);
CREATE TABLE reading_evidence (
    owner TEXT NOT NULL,
    session TEXT NOT NULL,
    sequence TEXT NOT NULL,
    document TEXT NOT NULL,
    generation TEXT NOT NULL,
    revision TEXT NOT NULL,
    observation TEXT NOT NULL,
    PRIMARY KEY(owner,session,sequence)
);
CREATE INDEX reading_revision ON reading_evidence(owner,document,generation,revision);
CREATE TABLE reading_snapshots (
    owner TEXT NOT NULL,
    document TEXT NOT NULL,
    generation TEXT NOT NULL,
    legacy BLOB NOT NULL,
    checksum TEXT NOT NULL,
    PRIMARY KEY(owner,document,generation)
);
