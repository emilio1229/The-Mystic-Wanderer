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
