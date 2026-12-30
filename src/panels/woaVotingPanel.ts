import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  ModalBuilder, TextInputBuilder, TextInputStyle, type ButtonInteraction, type Interaction
} from "discord.js";
import { env } from "../config/env.js";
import {
  createPendingTopGamesVote, getPendingTopGamesVote, getTopGamesUsername,
  getWoAVoteSummary, markTopGamesVoteClaimed, setTopGamesUsername, WOA_VOTE_XP
} from "../services/woaVotingService.js";
import { logError, logInfo } from "../utils/logger.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";
const TOP_GAMES_API = "https://api.top-games.net/v1/votes";
const activeChecks = new Set<string>();

function nextVoteLine(date: Date | null) {
  return date ? "Available <t:" + Math.floor(date.getTime() / 1000) + ":R> (<t:" + Math.floor(date.getTime() / 1000) + ":t>)" : "**Ready to vote**";
}

function usernameModal(current: string | null) {
  const modal = new ModalBuilder().setCustomId(PANEL_ID + ":username").setTitle("Link Top Games Username");
  const input = new TextInputBuilder().setCustomId("username").setLabel("Your Top Games player name")
    .setPlaceholder("Enter the exact name you vote with").setStyle(TextInputStyle.Short)
    .setRequired(true).setMinLength(2).setMaxLength(64);
  if (current) input.setValue(current.slice(0, 64));
  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  return modal;
}

export async function buildWoAVotingPanel(guildId: string, userId: string, notice?: string) {
  const summary = await getWoAVoteSummary(guildId, userId);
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
      "⏳ Next vote: " + nextVoteLine(summary.topGamesNextAt) + "\n" +
      "🎮 Linked player name: **" + (summary.topGamesUsername ?? "Not linked") + "**" +
      (notice ? "\n\n" + notice : "")
    )
    .addFields({
      name: "How Top Games tracking works",
      value: "Link the exact player name you use on Top Games once. After voting, press **Check Top Games Vote**. The bot records the vote only after Top Games confirms the claim. Top Games votes are counted separately and do not award Community XP."
    })
    .setFooter({ text: "Both cooldowns are independent • Each site uses a two-hour interval" });

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(TOP_GAMES_URL)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":link").setLabel("🔗 Link Top Games Name").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(PANEL_ID + ":check").setLabel("✓ Check Top Games Vote").setStyle(ButtonStyle.Success)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Refresh").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("woa:realm:menu:journey").setLabel("◀ My WoA Journey").setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

async function checkTopGamesVote(interaction: ButtonInteraction) {
  const guildId = interaction.guildId!;
  const userId = interaction.user.id;
  const username = await getTopGamesUsername(guildId, userId);
  if (!username) {
    await interaction.update(await buildWoAVotingPanel(guildId, userId, "🔗 Link your Top Games player name first, then check again."));
    return;
  }
  if (!env.topGamesApiKey) {
    await interaction.update(await buildWoAVotingPanel(guildId, userId, "⚠️ Top Games tracking is not configured yet. The vote link still works; the bot has not counted this vote."));
    return;
  }
  const lockKey = guildId + ":" + userId;
  if (activeChecks.has(lockKey)) {
    await interaction.update(await buildWoAVotingPanel(guildId, userId, "⏳ Your Top Games vote check is already running. Refresh in a moment."));
    return;
  }
  activeChecks.add(lockKey);
  try {
    const pending = await getPendingTopGamesVote(guildId, userId, username);
    const query = "server_token=" + encodeURIComponent(env.topGamesApiKey) + "&playername=" + encodeURIComponent(username);
    const statusResponse = await fetch(TOP_GAMES_API + "/check?" + query, { signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!statusResponse.ok) throw new Error("Top Games status API returned HTTP " + statusResponse.status);
    const status = (await statusResponse.text()).trim();
    if (status === "0") {
      await interaction.update(await buildWoAVotingPanel(guildId, userId, "🕒 Top Games has not made a vote available for that player name yet. Make sure you completed the vote, then try again."));
      return;
    }
    if (status === "2") {
      if (pending) {
        // Recover a prior claim whose HTTP response or database acknowledgement was interrupted.
        await markTopGamesVoteClaimed(pending.externalVoteId);
        await interaction.update(await buildWoAVotingPanel(guildId, userId, "✅ Top Games confirms your earlier vote claim. Your total has been reconciled."));
      } else {
        await interaction.update(await buildWoAVotingPanel(guildId, userId, "ℹ️ Top Games reports this vote was already claimed. It was not added again."));
      }
      return;
    }
    if (status !== "1") throw new Error("Top Games returned an unexpected vote status.");
    const pendingVote = pending ?? await createPendingTopGamesVote(guildId, userId, username);
    const claimResponse = await fetch(TOP_GAMES_API + "/claim-username?" + query, {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      redirect: "error"
    });
    if (!claimResponse.ok) throw new Error("Top Games claim API returned HTTP " + claimResponse.status);
    const claim = (await claimResponse.text()).trim();
    if (claim === "1") {
      await markTopGamesVoteClaimed(pendingVote.externalVoteId);
      logInfo("Top Games vote claim confirmed.", { guildId, userId });
      await interaction.update(await buildWoAVotingPanel(guildId, userId, "✅ Top Games confirmed your vote. It has been added to your vote total."));
      return;
    }
    if (claim === "0" || claim === "2") {
      await interaction.update(await buildWoAVotingPanel(guildId, userId, "ℹ️ Top Games did not confirm a new claim. Your vote total was not changed."));
      return;
    }
    throw new Error("Top Games returned an unexpected claim response.");
  } catch (error) {
    logError("Top Games vote check failed.", error, { guildId, userId });
    await interaction.update(await buildWoAVotingPanel(guildId, userId, "⚠️ Top Games could not confirm the vote right now. Nothing has been counted. Please try again shortly."));
  } finally {
    activeChecks.delete(lockKey);
  }
}

export async function handleWoAVotingPanel(interaction: Interaction) {
  if (interaction.isModalSubmit() && interaction.customId === PANEL_ID + ":username") {
    if (!interaction.guildId) {
      await interaction.reply({ content: "Open Support WoA inside the WoA server.", flags: MessageFlags.Ephemeral });
      return true;
    }
    const username = interaction.fields.getTextInputValue("username").trim();
    if (username.length < 2 || username.length > 64 || /[\u0000-\u001f\u007f]/.test(username)) {
      await interaction.reply({ content: "Please enter the exact Top Games player name (2–64 characters).", flags: MessageFlags.Ephemeral });
      return true;
    }
    try {
      await setTopGamesUsername(interaction.guildId, interaction.user.id, username);
      await interaction.reply({ ...await buildWoAVotingPanel(interaction.guildId, interaction.user.id, "✅ Top Games player name linked."), flags: MessageFlags.Ephemeral });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        await interaction.reply({ content: "That Top Games player name is already linked to another WoA member. If this is your name, ask the Council to review the link.", flags: MessageFlags.Ephemeral });
        return true;
      }
      throw error;
    }
    return true;
  }
  if (!interaction.isButton() || !interaction.customId.startsWith(PANEL_ID + ":")) return false;
  if (!interaction.guildId) {
    await interaction.reply({ content: "Open Support WoA inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  if (interaction.customId === PANEL_ID + ":open") {
    await interaction.reply({ ...await buildWoAVotingPanel(interaction.guildId, interaction.user.id), flags: MessageFlags.Ephemeral });
    return true;
  }
  if (interaction.customId === PANEL_ID + ":link") {
    const username = await getTopGamesUsername(interaction.guildId, interaction.user.id);
    await interaction.showModal(usernameModal(username));
    return true;
  }
  if (interaction.customId === PANEL_ID + ":check") {
    await checkTopGamesVote(interaction);
    return true;
  }
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
