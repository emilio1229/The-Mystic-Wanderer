import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, type Interaction
} from "discord.js";
import { env } from "../config/env.js";
import { createTopGamesVoteTicket } from "../services/topGamesVoteBridge.js";
import { getWoAVoteSummary, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_VOTE_URL = "https://top-games.net/arksa/vote/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

function nextVoteLine(date: Date | null) {
  return date ? "<t:" + Math.floor(date.getTime() / 1000) + ":R>" : "**Ready now**";
}

export async function buildWoAVotingPanel(guildId: string, userId: string, username: string, notice?: string) {
  const summary = await getWoAVoteSummary(guildId, userId);
  const ticket = createTopGamesVoteTicket(guildId, userId, username);
  const topGamesVoteUrl = env.publicBaseUrl
    ? env.publicBaseUrl + "/vote/topgames?ticket=" + encodeURIComponent(ticket)
    : TOP_GAMES_VOTE_URL;

  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ SUPPORT WIZARDS OF ARK")
    .setDescription(
      "Every vote helps WoA grow. Your two voting sites are tracked separately, each with its own two-hour cooldown.\n\n" +
      "**ARK ASA SERVER RANKINGS**\n" +
      "✦ Lifetime votes: **" + summary.lifetime + "** • This UTC week: **" + summary.weekly + "**\n" +
      "⏳ Vote again in: " + nextVoteLine(summary.arkasaNextAt) + "\n" +
      "✧ Each verified vote earns **" + WOA_VOTE_XP + " Community XP** when your Discord/player account is linked.\n\n" +
      "**TOP GAMES**\n" +
      "✦ Lifetime successful votes: **" + summary.topGamesLifetime + "**\n" +
      "⏳ Vote again in: " + nextVoteLine(summary.topGamesNextAt) +
      (notice ? "\n\n" + notice : "")
    )
    .addFields({
      name: "Top Games vote tracking",
      value: "Use the personal vote link and enter your Discord username exactly as shown in the vote page. Only a successful Top Games API check and claim counts toward the leaderboard. Top Games votes do not award Community XP."
    })
    .setFooter({ text: "Independent two-hour cooldowns • Top Games vote links are personal; do not share them" });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(topGamesVoteUrl)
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
    // Replace the existing ephemeral Realm panel instead of creating a second message.
    await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id, interaction.user.username));
    return true;
  }
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id, interaction.user.username));
  return true;
}
