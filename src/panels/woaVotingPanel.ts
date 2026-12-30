import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, type ButtonInteraction, type Interaction } from "discord.js";
import { getWoAVoteSummary, getWoAWeeklyVoterLeaderboard, WOA_VOTE_XP } from "../services/woaVotingService.js";

const PANEL_ID = "woa:realm:voting";
const TOP_GAMES_URL = "https://top-games.net/arksa/thewizardsofark";
const ARKASA_URL = "https://arkasaserver.com/server/thewizardsofark";

export async function buildWoAVotingPanel(guildId: string, userId: string) {
  const [summary, leaders] = await Promise.all([
    getWoAVoteSummary(guildId, userId),
    getWoAWeeklyVoterLeaderboard(guildId, 10)
  ]);
  const currentRank = leaders.findIndex(entry => entry.userId === userId);
  const leaderboard = leaders.length
    ? leaders.map((entry, index) => {
        const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "**" + (index + 1) + ".**";
        return medal + " **" + entry.name + "** — " + entry.votes + " vote" + (entry.votes === 1 ? "" : "s");
      }).join("\n")
    : "No verified votes have been recorded this week. Be the first to support WoA!";
  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY SUPPORT" })
    .setTitle("🗳️ WEEKLY VOTER CHALLENGE")
    .setDescription("Every verified vote helps WoA grow. Support the Realm, earn **" + WOA_VOTE_XP + " Community XP** per verified vote, and climb the weekly rankings.\n\n**Your support**\n✦ Lifetime verified votes: **" + summary.lifetime + "**\n📅 This week: **" + summary.weekly + "**\n🏆 Weekly position: **" + (currentRank >= 0 ? "#" + (currentRank + 1) : summary.weekly > 0 ? "Outside Top 10" : "Unranked") + "**\n\n**TOP 10 THIS WEEK**\n" + leaderboard)
    .addFields({ name: "How it works", value: "Vote on either listing page. ARK ASA Server Rankings votes are tracked automatically when your Discord/player account is linked. Top Games is currently a direct voting link and is not included in verified totals." })
    .setFooter({ text: "Weekly standings reset every Monday • Prizes are announced by the WoA Council" });
  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel("Vote on ARK ASA Rankings").setStyle(ButtonStyle.Link).setURL(ARKASA_URL),
        new ButtonBuilder().setLabel("Vote on Top Games").setStyle(ButtonStyle.Link).setURL(TOP_GAMES_URL)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(PANEL_ID + ":refresh").setLabel("🔄 Refresh Rankings").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("woa:realm:menu:journey").setLabel("◀ My WoA Journey").setStyle(ButtonStyle.Secondary)
      )
    ]
  };
}

export async function handleWoAVotingPanel(interaction: Interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith(PANEL_ID)) return false;
  if (!interaction.guildId) {
    await interaction.reply({ content: "Open the WoA Voting Challenge inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  await interaction.update(await buildWoAVotingPanel(interaction.guildId, interaction.user.id));
  return true;
}
