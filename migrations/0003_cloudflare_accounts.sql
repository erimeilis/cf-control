-- CF Control - Dynamic Cloudflare Accounts
-- Accounts that can be added/removed via UI (in addition to .env accounts)

-- Cloudflare Accounts: Dynamic account management
CREATE TABLE IF NOT EXISTS "cloudflareAccounts" (
    "id" TEXT PRIMARY KEY NOT NULL,
    "name" TEXT NOT NULL UNIQUE,
    "token" TEXT NOT NULL,
    "addedBy" TEXT NOT NULL,
    "addedAt" INTEGER NOT NULL,
    "note" TEXT
);

-- Index for name lookups
CREATE INDEX IF NOT EXISTS "idx_cloudflareAccounts_name" ON "cloudflareAccounts"("name");
