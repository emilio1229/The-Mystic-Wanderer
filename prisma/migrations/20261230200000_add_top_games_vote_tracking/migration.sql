-- Additive Top Games vote tracking. Existing vote and profile records remain intact.
-- The profile table may not exist yet in clean CI databases before the schema push;
-- production databases already have it. The later Prisma schema push creates it in CI.
DO $$
BEGIN
  IF to_regclass('"WoACommunityProfile"') IS NOT NULL THEN
    ALTER TABLE "WoACommunityProfile"
      ADD COLUMN IF NOT EXISTS "topGamesUsername" TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS "WoACommunityProfile_guildId_topGamesUsername_key"
      ON "WoACommunityProfile"("guildId", "topGamesUsername");
  END IF;
END $$;

ALTER TABLE "WoAVote"
  ADD COLUMN IF NOT EXISTS "provider" TEXT NOT NULL DEFAULT 'arkasa',
  ADD COLUMN IF NOT EXISTS "providerUsername" TEXT;

CREATE INDEX IF NOT EXISTS "WoAVote_guildId_provider_discordUserId_votedAt_idx"
  ON "WoAVote"("guildId", "provider", "discordUserId", "votedAt");

CREATE INDEX IF NOT EXISTS "WoAVote_provider_providerUsername_providerClaimedAt_idx"
  ON "WoAVote"("provider", "providerUsername", "providerClaimedAt");
