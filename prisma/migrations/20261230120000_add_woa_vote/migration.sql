-- Additive-only migration. Existing application tables and records are untouched.
-- IF NOT EXISTS also supports deployments where the old startup db push already
-- created this table before the migration workflow was introduced.
CREATE TABLE IF NOT EXISTS "WoAVote" (
    "id" TEXT NOT NULL,
    "externalVoteId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "discordUserId" TEXT,
    "votedAt" TIMESTAMP(3) NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WoAVote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WoAVote_externalVoteId_key"
    ON "WoAVote"("externalVoteId");

CREATE INDEX IF NOT EXISTS "WoAVote_guildId_discordUserId_votedAt_idx"
    ON "WoAVote"("guildId", "discordUserId", "votedAt");

CREATE INDEX IF NOT EXISTS "WoAVote_guildId_votedAt_idx"
    ON "WoAVote"("guildId", "votedAt");


-- Polling cursor and provider claim retry metadata.
ALTER TABLE "WoAVote"
    ADD COLUMN IF NOT EXISTS "eosId" TEXT,
    ADD COLUMN IF NOT EXISTS "providerClaimedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "WoAVote_providerClaimedAt_votedAt_idx"
    ON "WoAVote"("providerClaimedAt", "votedAt");

CREATE TABLE IF NOT EXISTS "WoAVotingSyncState" (
    "id" TEXT NOT NULL,
    "lastVoteId" BIGINT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WoAVotingSyncState_pkey" PRIMARY KEY ("id")
);
