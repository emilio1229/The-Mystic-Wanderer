import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, type Interaction
} from "discord.js";
import { getWoAVoteSummary, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_VOTE_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

function nextVoteLine(date: Date | null) {
  return date ? "<t:" + Math.floor(date.getTime() / 1000) + ":R>" : "**Ready now**";
}

export async function buildWoAVotingPanel(guildId: string, userId: string, username: string, notice?: string) {
  const summary = await getWoAVoteSummary(guildId, userId);

  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ SUPPORT WIZARDS OF ARK")
    .setDescription(
      "Every vote helps WoA grow. Your two voting sites are shown below.\n\n" +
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
      name: "Top Games voting",
      value: "Opens the official Wizards of Ark listing on Top Games. This button is link-only; votes are not credited to the WoA leaderboard or awarded Community XP unless reliable vote verification becomes available."
    })
    .setFooter({ text: "Support WoA • Vote on both listing sites" });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(TOP_GAMES_VOTE_URL)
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
