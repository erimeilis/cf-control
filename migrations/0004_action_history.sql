-- CF Control - Action History
-- Audit log for mass actions performed on zones

CREATE TABLE IF NOT EXISTS "actionHistory" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    "userEmail" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,  -- 'purge-all', 'purge-url', etc.
    "actionName" TEXT NOT NULL,  -- Human-readable name
    "zoneCount" INTEGER NOT NULL,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "duration" INTEGER,  -- milliseconds
    "details" TEXT,  -- JSON array of zone results
    "createdAt" INTEGER NOT NULL
);

-- Index for querying by user and time
CREATE INDEX IF NOT EXISTS "idx_actionHistory_userId" ON "actionHistory"("userId");
CREATE INDEX IF NOT EXISTS "idx_actionHistory_createdAt" ON "actionHistory"("createdAt" DESC);
