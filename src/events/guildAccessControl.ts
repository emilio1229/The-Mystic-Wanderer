import { Events, type Guild } from "discord.js";
import type { BotClient } from "../index.js";
import { env } from "../config/env.js";
import { logInfo } from "../utils/logger.js";

function isGuildAllowed(guildId: string): boolean {
  return env.allowedGuildIds.length > 0 && env.allowedGuildIds.includes(guildId);
}

async function enforceGuildAllowlist(guild: Guild): Promise<void> {
  if (isGuildAllowed(guild.id)) {
    return;
  }

  logInfo("Leaving unauthorized guild because it is not on the explicit allowlist.", {
    guildId: guild.id,
    guildName: guild.name,
    allowlistConfigured: env.allowedGuildIds.length > 0
  });
  await guild.leave().catch(() => {});
}

/** Leaves every guild not explicitly listed in ALLOWED_GUILD_IDS, including when it is unset. */
export async function enforceStartupGuildAllowlist(client: BotClient): Promise<void> {
  if (env.allowedGuildIds.length === 0) {
    logInfo("ALLOWED_GUILD_IDS is empty. Guild access is deny-by-default.");
  }

  for (const guild of client.guilds.cache.values()) {
    await enforceGuildAllowlist(guild);
  }
}

/** Leaves guilds the bot is invited into later unless they are explicitly allowlisted. */
export function registerGuildCreateAccessControl(client: BotClient) {
  if (env.allowedGuildIds.length === 0) {
    logInfo("ALLOWED_GUILD_IDS is empty. Newly joined guilds will be rejected.");
  }

  client.on(Events.GuildCreate, guild => {
    void enforceGuildAllowlist(guild);
  });
}
