import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, type Interaction
} from "discord.js";
import { env } from "../config/env.js";
import { createTopGamesVoteTicket } from "../services/topGamesVoteBridge.js";
import { getWoAVoteSummary, setTopGamesUsername, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_VOTE_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

function nextVoteLine(date: Date | null) {
  return date ? "<t:" + Math.floor(date.getTime() / 1000) + ":R>" : "**Ready now**";
}

export async function buildWoAVotingPanel(guildId: string, userId: string, notice?: string) {
  const summary = await getWoAVoteSummary(guildId, userId);
  const topGamesUsername = summary.topGamesUsername;
  const trackingConfigured = Boolean(topGamesUsername && env.publicBaseUrl && env.topGamesApiKey);
  const voteUrl = trackingConfigured
    ? env.publicBaseUrl + "/vote/topgames?ticket=" + encodeURIComponent(
        createTopGamesVoteTicket(guildId, userId, topGamesUsername!)
      )
    : TOP_GAMES_VOTE_URL;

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
      "✦ Username: **" + (topGamesUsername ?? "Not set") + "**\n" +
      "✦ Lifetime successful votes: **" + summary.topGamesLifetime + "**\n" +
      "⏳ Vote again in: " + nextVoteLine(summary.topGamesNextAt) +
      (notice ? "\n\n" + notice : "")
    )
    .addFields({
      name: "Top Games vote tracking",
      value: trackingConfigured
        ? "Your Top Games username is linked to this Discord account. Use the vote button below, complete your vote, and keep the tracking page open while it confirms and claims the vote. Top Games votes are tracked separately and do not award Community XP."
        : !topGamesUsername
          ? "Set your exact Top Games / ARK player username first. The tracking page uses that username to match your completed vote to this Discord account."
          : "Your username is saved, but automatic tracking is not configured yet. The vote link remains available; no vote will be counted until the tracking service is configured."
    })
    .setFooter({ text: "Support WoA • Vote on both listing sites" });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(voteUrl)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":username").setLabel(topGamesUsername ? "✏️ Update Top Games Username" : "🔗 Set Top Games Username").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Refresh").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("woa:realm:menu:journey").setLabel("◀ My WoA Journey").setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

export async function handleWoAVotingPanel(interaction: Interaction) {
  if (interaction.isModalSubmit() && interaction.customId === PANEL_ID + ":username:submit") {
    if (!interaction.guildId) {
      await interaction.reply({ content: "Set your Top Games username inside the WoA server.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const username = interaction.fields.getTextInputValue("username").trim();
    if (username.length < 2 || username.length > 64 || username.trim().length < 2 || Array.from(username).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
      await interaction.reply({
        content: "Enter your exact Top Games player username (2–64 characters). Control characters are not allowed.",
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
    try {
      await setTopGamesUsername(interaction.guildId, interaction.user.id, username);
      const updated = await buildWoAVotingPanel(interaction.guildId, interaction.user.id, "✅ Top Games username saved. Your next vote will be linked to this Discord account.");
      if (interaction.isFromMessage()) await interaction.update(updated);
      else await interaction.reply({ ...updated, flags: MessageFlags.Ephemeral });
    } catch (error) {
      const duplicate = typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
      await interaction.reply({
        content: duplicate
          ? "That Top Games username is already linked to another WoA Discord account. Check the spelling or contact the Council if this is your account."
          : "I couldn't save that username right now. Please try again.",
        flags: MessageFlags.Ephemeral
      });
    }
    return true;
  }

  if (!interaction.isButton() || !interaction.customId.startsWith(PANEL_ID + ":")) return false;
  if (!interaction.guildId) {
    await interaction.reply({ content: "Open Support WoA inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (interaction.customId === PANEL_ID + ":username") {
    const summary = await getWoAVoteSummary(interaction.guildId, interaction.user.id);
    const modal = new ModalBuilder()
      .setCustomId(PANEL_ID + ":username:submit")
      .setTitle("Top Games Username");
    const input = new TextInputBuilder()
      .setCustomId("username")
      .setLabel("Your exact Top Games player username")
      .setPlaceholder("Enter the username shown on Top Games")
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(2)
      .setMaxLength(64);
    if (summary.topGamesUsername) input.setValue(summary.topGamesUsername);
    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
    await interaction.showModal(modal);
    return true;
  }
  // Refresh and navigation continue to edit this same ephemeral panel.
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
