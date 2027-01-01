import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, type Interaction
} from "discord.js";
import { env } from "../config/env.js";
import { recordVerifiedTopGamesVote } from "../services/topGamesVoteBridge.js";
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
  const trackingConfigured = Boolean(topGamesUsername && env.topGamesApiKey);

  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ SUPPORT WIZARDS OF ARK")
    .setDescription(
      "Every vote helps WoA grow. Your two voting sites are shown below.\\n\\n" +
      "**ARK ASA SERVER RANKINGS**\\n" +
      "✦ Lifetime votes: **" + summary.lifetime + "** • This UTC week: **" + summary.weekly + "**\\n" +
      "⏳ Vote again in: " + nextVoteLine(summary.arkasaNextAt) + "\\n" +
      "✧ Each verified vote earns **" + WOA_VOTE_XP + " Community XP** when your Discord/player account is linked.\\n\\n" +
      "**TOP GAMES**\\n" +
      "✦ Username: **" + (topGamesUsername ?? "Not set") + "**\\n" +
      "✦ Lifetime successful votes: **" + summary.topGamesLifetime + "**\\n" +
      "⏳ Vote again in: " + nextVoteLine(summary.topGamesNextAt) +
      (notice ? "\\n\\n" + notice : "")
    )
    .addFields({
      name: "Top Games vote tracking",
      value: trackingConfigured
        ? "The Vote on Top Games button opens the official WoA page directly. Enter your saved username in Top Games' username field, complete the vote, return here, then press **Check Top Games Vote**. The bot checks and claims the provider-confirmed vote. Top Games votes are tracked separately and do not award Community XP."
        : !topGamesUsername
          ? "Set your exact Top Games player username first. The vote button opens Top Games directly; after voting, return here and check the vote."
          : "Your username is saved, but the Top Games API key is not configured. The direct vote link remains available; votes cannot be verified or counted until the provider API is configured."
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
        new ButtonBuilder().setCustomId(PANEL_ID + ":username").setLabel(topGamesUsername ? "✏️ Update Top Games Username" : "🔗 Set Top Games Username").setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Check Top Games Vote").setStyle(ButtonStyle.Secondary),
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
      const updated = await buildWoAVotingPanel(interaction.guildId, interaction.user.id, "✅ Top Games username saved. Use this exact username when voting.");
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

  if (interaction.customId === PANEL_ID + ":refresh") {
    const summary = await getWoAVoteSummary(interaction.guildId, interaction.user.id);
    if (!summary.topGamesUsername) {
      await interaction.update(await buildWoAVotingPanel(
        interaction.guildId,
        interaction.user.id,
        "Set your exact Top Games username before checking a vote."
      ));
      return true;
    }
    if (!env.topGamesApiKey) {
      await interaction.update(await buildWoAVotingPanel(
        interaction.guildId,
        interaction.user.id,
        "Top Games verification is not configured yet. Your vote was not counted."
      ));
      return true;
    }

    try {
      const result = await recordVerifiedTopGamesVote(
        interaction.guildId,
        interaction.user.id,
        summary.topGamesUsername
      );
      const notice = result.recorded
        ? "✅ Top Games confirmed and claimed your vote. Your lifetime total has been updated."
        : result.reason === "user_cooldown"
          ? "⏳ Your last verified Top Games vote is already recorded. Please wait for the displayed cooldown."
          : result.reason === "already_claimed"
            ? "Top Games says this username's vote was already claimed. No duplicate was added."
            : result.reason === "claim_failed"
              ? "Top Games found a vote but did not confirm the claim. Nothing was counted; please try again shortly."
              : "Top Games has not found an unclaimed vote for this username yet. Complete the vote, then check again. Nothing was counted.";
      await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id, notice));
    } catch {
      await interaction.update(await buildWoAVotingPanel(
        interaction.guildId,
        interaction.user.id,
        "Top Games could not be reached or returned an unexpected response. Nothing was counted; please try again later."
      ));
    }
    return true;
  }

  // Panel actions always edit the existing ephemeral message.
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
