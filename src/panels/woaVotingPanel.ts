import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, type Interaction
} from "discord.js";
import { env } from "../config/env.js";
import { createTopGamesVoteTicket } from "../services/topGamesVoteBridge.js";
import { getWoAVoteSummary, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

function nextVoteLine(date: Date | null) {
  return date ? "Available <t:" + Math.floor(date.getTime() / 1000) + ":R> (<t:" + Math.floor(date.getTime() / 1000) + ":t>)" : "**Ready to vote**";
}

export async function buildWoAVotingPanel(guildId: string, userId: string, notice?: string) {
  const summary = await getWoAVoteSummary(guildId, userId);
  const ticket = createTopGamesVoteTicket(guildId, userId);
  const topGamesBridgeUrl = env.publicBaseUrl
    ? env.publicBaseUrl + "/vote/topgames/" + ticket
    : TOP_GAMES_URL;

  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ SUPPORT WIZARDS OF ARK")
    .setDescription(
      "Every vote helps WoA grow. Your two voting sites are tracked separately, each with its own two-hour cooldown.\n\n" +
      "**ARK ASA SERVER RANKINGS**\n" +
      "✦ Lifetime votes: **" + summary.lifetime + "** • This UTC week: **" + summary.weekly + "**\n" +
      "⏳ Next vote: " + nextVoteLine(summary.arkasaNextAt) + "\n" +
      "✧ Each verified vote earns **" + WOA_VOTE_XP + " Community XP** when your Discord/player account is linked.\n\n" +
      "**TOP GAMES**\n" +
      "✦ Lifetime successful votes: **" + summary.topGamesLifetime + "**\n" +
      "⏳ Next vote: " + nextVoteLine(summary.topGamesNextAt) +
      (notice ? "\n\n" + notice : "")
    )
    .addFields({
      name: "Automatic Top Games tracking",
      value: env.publicBaseUrl
        ? "No username linking and no manual check. Open the WoA vote page, launch Top Games from there, and complete your vote. Keep the WoA page open; it detects the verified vote and updates your total automatically. Top Games verifies by network address, so a shared connection can only be credited once per two-hour window. Top Games votes do not award Community XP."
        : "Top Games is temporarily link-only because the WoA public vote bridge URL is unavailable. No unverified vote will be counted. Top Games votes do not award Community XP."
    })
    .setFooter({ text: "Independent two-hour cooldowns • Top Games vote links are personal; do not share them" });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(topGamesBridgeUrl)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Refresh").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("woa:realm:menu:journey").setLabel("◀ My WoA Journey").setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

export async function handleWoAVotingPanel(interaction: Interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith(PANEL_ID + ":")) return false;
  if (!interaction.guildId) {
    await interaction.reply({ content: "Open Support WoA inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (interaction.customId === PANEL_ID + ":open") {
    await interaction.reply({ ...await buildWoAVotingPanel(interaction.guildId, interaction.user.id), flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
