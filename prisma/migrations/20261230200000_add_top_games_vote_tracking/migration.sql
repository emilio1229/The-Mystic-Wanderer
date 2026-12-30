-- Additive Top Games vote tracking. Existing vote and profile records remain intact.
ALTER TABLE "WoACommunityProfile"
  ADD COLUMN IF NOT EXISTS "topGamesUsername" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "WoACommunityProfile_guildId_topGamesUsername_key"
  ON "WoACommunityProfile"("guildId", "topGamesUsername");

ALTER TABLE "WoAVote"
  ADD COLUMN IF NOT EXISTS "provider" TEXT NOT NULL DEFAULT 'arkasa',
  ADD COLUMN IF NOT EXISTS "providerUsername" TEXT;

CREATE INDEX IF NOT EXISTS "WoAVote_guildId_provider_discordUserId_votedAt_idx"
  ON "WoAVote"("guildId", "provider", "discordUserId", "votedAt");

CREATE INDEX IF NOT EXISTS "WoAVote_provider_providerUsername_providerClaimedAt_idx"
  ON "WoAVote"("provider", "providerUsername", "providerClaimedAt");
