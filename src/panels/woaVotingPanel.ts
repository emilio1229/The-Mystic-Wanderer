import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, type Interaction } from "discord.js";
import { getWoAVoteSummary, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

export async function buildWoAVotingPanel(guildId: string, userId: string) {
  const summary = await getWoAVoteSummary(guildId, userId);
  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ SUPPORT WIZARDS OF ARK")
    .setDescription(
      "Every vote helps WoA grow. Each verified ARK ASA Server Rankings vote earns **" + WOA_VOTE_XP + " Community XP**. That XP is added directly to your existing WoA Journey progression and counts toward the same Community Rankings as your other activities.\n\n" +
      "**Your support**\n" +
      "✦ Lifetime verified votes: **" + summary.lifetime + "**\n" +
      "📅 Verified votes this UTC week: **" + summary.weekly + "**\n" +
      "✧ Community XP earned from voting: **" + (summary.lifetime * WOA_VOTE_XP) + " XP**"
    )
    .addFields({
      name: "How it works",
      value: "Vote on either listing page. ARK ASA Server Rankings votes are tracked automatically when your Discord/player account is linked. Top Games is a direct voting link for now and does not award XP."
    })
    .setFooter({ text: "Weekly totals follow the WoA Community Rankings • Week starts Monday 00:00 UTC" });
  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(TOP_GAMES_URL)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Refresh").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("woa:realm:menu:journey").setLabel("◀ My WoA Journey").setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

export async function handleWoAVotingPanel(interaction: Interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith(PANEL_ID)) return false;
  if (!interaction.guildId) {
    await interaction.reply({ content: "Open Support WoA inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
