-- CF Control - Zone Sets
-- Named collections of zones for quick selection

-- Zone Sets: Named collections of zones
CREATE TABLE IF NOT EXISTS "zoneSets" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT DEFAULT '#F59E0B',
    "createdAt" INTEGER NOT NULL,
    "updatedAt" INTEGER NOT NULL
);

-- Zone Set Members: Many-to-many relationship between sets and zones
CREATE TABLE IF NOT EXISTS "zoneSetMembers" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "setId" TEXT NOT NULL REFERENCES "zoneSets"("id") ON DELETE CASCADE,
    "zoneId" TEXT NOT NULL,
    "zoneName" TEXT NOT NULL,
    "accountName" TEXT,
    "addedAt" INTEGER NOT NULL,
    UNIQUE("setId", "zoneId")
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS "idx_zoneSets_userId" ON "zoneSets"("userId");
CREATE INDEX IF NOT EXISTS "idx_zoneSetMembers_setId" ON "zoneSetMembers"("setId");
CREATE INDEX IF NOT EXISTS "idx_zoneSetMembers_zoneId" ON "zoneSetMembers"("zoneId");
