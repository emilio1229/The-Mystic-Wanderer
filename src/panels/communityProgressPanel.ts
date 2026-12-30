import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
  type Interaction
} from "discord.js";
import {
  getCommunityProfile,
  getCommunityLeaderboard,
  getCommunityVoterLeaderboard,
  getCommunityXpBreakdown,
  getCommunityHallOfLegends,
  getCommunityMonthlyChampions,
  getUnlockedCommunityTitles,
  setCommunityDisplayTitle
} from "../services/communityProgressService.js";

const PREFIX = "woa:realm:community";
const HOME = "woa:realm:menu:journey";
const PURPLE = 0x542080;
const GOLD = 0xD6AE55;

function button(label: string, action: string, style: ButtonStyle = ButtonStyle.Secondary) {
  return new ButtonBuilder().setLabel(label).setCustomId(action.startsWith("woa:realm:") ? action : PREFIX + ":" + action).setStyle(style);
}
function xp(value: number | bigint) { return value.toLocaleString("en-US") + " XP"; }

export async function buildCommunityProgressHomeSummary(guildId: string, userId: string) {
  const data = await getCommunityProfile(guildId, userId);
  const progress = data.progress;
  const barLength = 12;
  const filled = progress.percent >= 100 ? barLength : Math.round(progress.percent / 100 * barLength);
  const bar = "▰".repeat(filled) + "▱".repeat(barLength - filled);
  return "**" + progress.tier + " · Level " + progress.level + "**\n" +
    "✦ " + xp(data.profile.totalXp) + " lifetime\n" +
    bar + " **" + progress.percent + "%** to " + "Level " + (progress.level + 1) + "\n" +
    "This month: **" + xp(data.monthlyXp) + "** · Monthly rank: **" + (data.monthlyRank ? "#" + data.monthlyRank : "Unranked") + "**\n" +
    "🗳️ Verified votes this week: **" + data.voteSummary.weekly + "**";
}

async function profileView(guildId: string, userId: string, viewerId: string) {
  const data = await getCommunityProfile(guildId, userId);
  const p = data.progress;
  const isSelf = userId === viewerId;
  const title = data.title || p.tier;
  const embed = new EmbedBuilder()
    .setColor(PURPLE)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  MEMBER PROFILE" })
    .setTitle("🪄 " + data.name)
    .setDescription("**" + title + "**\n" + p.tier + " · Level " + p.level + "\n\n" +
      "▰".repeat(Math.round(p.percent / 100 * 12)) + "▱".repeat(12 - Math.round(p.percent / 100 * 12)) +
      " **" + p.percent + "%** to Level " + (p.level + 1) +
      "\n" + xp(p.remaining) + " remaining")
    .addFields(
      { name: "✦ Lifetime XP", value: xp(data.profile.totalXp), inline: true },
      { name: "🏆 Lifetime Rank", value: data.lifetimeRank ? "#" + data.lifetimeRank : "Unranked", inline: true },
      { name: "🌙 Monthly XP", value: xp(data.monthlyXp), inline: true },
      { name: "📅 Weekly XP", value: xp(data.weeklyXp), inline: true },
      { name: "🎖️ Progress Tier", value: p.tier, inline: true },
      { name: "📜 Selected Title", value: title, inline: true },
      { name: "🗳️ Lifetime Votes", value: String(data.voteSummary.lifetime), inline: true },
      { name: "📅 Votes This Week", value: String(data.voteSummary.weekly), inline: true }
    )
    .setFooter({ text: "Wizards of Ark • WoA Community Profile" });
  if (data.avatarUrl) embed.setThumbnail(data.avatarUrl);
  const recent = data.recent.length
    ? data.recent.slice(0, 5).map(item => "• **+" + item.amount + " XP** — " + item.details + " · <t:" + Math.floor(item.createdAt.getTime() / 1000) + ":R>").join("\n")
    : "No XP activity recorded yet.";
  embed.addFields({ name: "Recent Activity", value: recent.slice(0, 1024), inline: false });
  const rows = [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      button("🏆 Rankings", "leaderboard:lifetime"),
      button("📊 XP Statistics", "stats"),
      button("🏅 Achievements", "achievements")
    ),
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      ...(isSelf ? [button("🏷️ Display Title", "titles")] : [button("My Profile", "profile")]),
      button("◀ My WoA Journey", HOME)
    )
  ];
  return { embeds: [embed], components: rows };
}

export async function buildCommunityProfilePanel(guildId: string, userId: string) {
  return profileView(guildId, userId, userId);
}

async function leaderboardView(guildId: string, period: "lifetime" | "month" | "week", mode: "xp" | "votes" = "xp") {
  const entries = mode === "votes"
    ? await getCommunityVoterLeaderboard(guildId, period)
    : await getCommunityLeaderboard(guildId, period);
  const periodLabel = period === "lifetime" ? "LIFETIME" : period === "month" ? "MONTHLY" : "WEEKLY";
  const heading = mode === "votes"
    ? "TOP VOTERS · " + periodLabel
    : period === "lifetime" ? "LIFETIME RANKINGS" : period === "month" ? "MONTHLY ASCENSION" : "WEEKLY RANKINGS";
  const body = entries.length
    ? entries.map((entry, index) => {
        const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "**" + (index + 1) + ".**";
        return medal + " **" + entry.name + "**\n" +
          (mode === "votes"
            ? "✦ **" + (entry as { votes: number }).votes + " verified votes**"
            : entry.title + " · Level " + entry.level + " · **" + xp((entry as { xp: number | bigint }).xp) + "**");
      }).join("\n\n")
    : mode === "votes"
      ? "No verified votes have been recorded in this period yet. Cast a vote for WoA to claim the first place."
      : "No community XP has been earned in this period yet. Be the first to climb the rankings.";
  const embed = new EmbedBuilder().setColor(mode === "votes" ? PURPLE : GOLD)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  COMMUNITY RANKINGS" })
    .setTitle((mode === "votes" ? "🗳️ " : "🏆 ") + heading)
    .setDescription(body)
    .setFooter({ text: mode === "votes"
      ? "Verified ARK ASA Server Rankings votes • Top 10 supporters"
      : period === "month" ? "Monthly XP resets at the start of each month • Lifetime XP is permanent" : "Wizards of Ark • Community Rankings" });
  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        button("Lifetime", "leaderboard:" + mode + ":lifetime", period === "lifetime" ? ButtonStyle.Primary : ButtonStyle.Secondary),
        button("Monthly", "leaderboard:" + mode + ":month", period === "month" ? ButtonStyle.Primary : ButtonStyle.Secondary),
        button("Weekly", "leaderboard:" + mode + ":week", period === "week" ? ButtonStyle.Primary : ButtonStyle.Secondary)
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        button("✦ Community XP", "leaderboard:xp:" + period, mode === "xp" ? ButtonStyle.Success : ButtonStyle.Secondary),
        button("🗳️ Top Voters", "leaderboard:votes:" + period, mode === "votes" ? ButtonStyle.Success : ButtonStyle.Secondary),
        button("◀ My WoA Journey", HOME)
      )
    ]
  };
}

async function statisticsView(guildId: string, userId: string) {
  const [data, breakdown] = await Promise.all([
    getCommunityProfile(guildId, userId),
    getCommunityXpBreakdown(guildId, userId)
  ]);
  const sourceNames: Record<string, string> = { message: "Community Messages", reaction: "Reactions Received", vote: "Verified Server Votes" };
  const lines = breakdown.length
    ? breakdown.map(item => "• **" + (sourceNames[item.source] || item.source) + "** — " + xp(item.xp) + " across " + item.awards + " awards").join("\n")
    : "No XP activity has been recorded yet.";
  const embed = new EmbedBuilder().setColor(PURPLE).setTitle("📊 YOUR XP STATISTICS")
    .setDescription("**Lifetime:** " + xp(data.profile.totalXp) + "\n**This month:** " + xp(data.monthlyXp) + "\n**This week:** " + xp(data.weeklyXp) + "\n\n**XP by activity**\n" + lines)
    .setFooter({ text: "Wizards of Ark • XP activity ledger" });
  return { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button("◀ My Profile", "profile"), button("◀ My WoA Journey", HOME))] };
}

async function achievementsView(guildId: string, userId: string) {
  const data = await getCommunityProfile(guildId, userId);
  const milestones = [
    { name: "First Steps", description: "Earn your first 100 lifetime XP.", xp: 100, level: 1 },
    { name: "Finding Your Feet", description: "Reach 1,000 lifetime XP.", xp: 1000, level: 1 },
    { name: "A Familiar Face", description: "Reach 5,000 lifetime XP.", xp: 5000, level: 1 },
    { name: "Dedicated", description: "Reach 25,000 lifetime XP.", xp: 25000, level: 1 },
    { name: "Veteran of WoA", description: "Reach 75,000 lifetime XP.", xp: 75000, level: 1 },
    { name: "The Long Road", description: "Reach Level 25.", xp: 0, level: 25 },
    { name: "Mastery", description: "Reach Level 50.", xp: 0, level: 50 },
    { name: "Beyond the Veil", description: "Reach Level 75.", xp: 0, level: 75 },
    { name: "Eternal", description: "Reach Level 100.", xp: 0, level: 100 }
  ];
  const lines = milestones.map(item => {
    const unlocked = data.profile.totalXp >= item.xp && data.progress.level >= item.level;
    return (unlocked ? "✅" : "🔒") + " **" + item.name + "** — " + item.description;
  });
  const unlocked = milestones.filter(item => data.profile.totalXp >= item.xp && data.progress.level >= item.level).length;
  const embed = new EmbedBuilder().setColor(PURPLE).setTitle("🏅 COMMUNITY ACHIEVEMENTS")
    .setDescription("**" + unlocked + " / " + milestones.length + " milestones unlocked**\n\n" + lines.join("\n"))
    .setFooter({ text: "Wizards of Ark • More rare and hidden achievements can be added over time" });
  return { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button("◀ My Profile", "profile"), button("◀ My WoA Journey", HOME))] };
}

async function hallView(guildId: string) {
  const [legends, champions] = await Promise.all([
    getCommunityHallOfLegends(guildId),
    getCommunityMonthlyChampions(guildId)
  ]);
  const championLines = champions.length
    ? champions.map(item => "• **" + item.monthKey + "** — " + item.displayName + " · " + xp(item.xp)).join("\n")
    : "The first monthly champion will be recorded when the first monthly competition closes.";
  const legendLines = legends.length
    ? legends.map((entry, index) => (index + 1) + ". **" + entry.name + "** — " + xp(entry.xp)).join("\n")
    : "The Hall is waiting for its first Eternal. The journey is long; the record will be permanent.";
  const embed = new EmbedBuilder().setColor(GOLD).setTitle("👑 HALL OF LEGENDS")
    .setDescription("**MONTHLY CHAMPIONS**\n" + championLines + "\n\n**ETERNAL LEGENDS · LEVEL 100+**\n" + legendLines)
    .setFooter({ text: "Wizards of Ark • Permanent community records" });
  return { embeds: [embed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button("🏆 Rankings", "leaderboard:lifetime"), button("◀ My WoA Journey", HOME))] };
}

async function titleSelectionView(guildId: string, userId: string) {
  const data = await getCommunityProfile(guildId, userId);
  const titles = getUnlockedCommunityTitles(data.profile.totalXp);
  const select = new StringSelectMenuBuilder()
    .setCustomId(PREFIX + ":title-select")
    .setPlaceholder("Choose one of your unlocked titles")
    .setMinValues(1).setMaxValues(1)
    .addOptions(titles.map(title => ({
      label: title,
      value: title,
      description: title === data.title ? "Currently displayed on your profile" : "Unlocked title"
    })));
  return {
    embeds: [new EmbedBuilder().setColor(PURPLE).setTitle("🏷️ CHOOSE YOUR DISPLAY TITLE")
      .setDescription("Your unlocked titles are collected here. Choose one to display on your private WoA Journey. Your progression tier and level remain unchanged.")],
    components: [
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select),
      new ActionRowBuilder<ButtonBuilder>().addComponents(button("◀ My Profile", "profile"))
    ]
  };
}


export async function handleCommunityProgressInteraction(interaction: Interaction) {
  if (!interaction.isMessageComponent() || !interaction.customId.startsWith(PREFIX + ":")) return false;
  if (!interaction.guildId) {
    if (interaction.isButton()) await interaction.reply({ content: "Use WoA Community Progress inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  const action = interaction.customId.slice((PREFIX + ":").length);
  if (interaction.isStringSelectMenu() && action === "title-select") {
    const saved = await setCommunityDisplayTitle(interaction.guildId, interaction.user.id, interaction.values[0]);
    await interaction.update(await profileView(interaction.guildId, interaction.user.id, interaction.user.id));
    if (!saved) return true;
    return true;
  }
  if (!interaction.isButton()) return true;
  if (action === "profile") await interaction.update(await profileView(interaction.guildId, interaction.user.id, interaction.user.id));
  else if (action === "titles") await interaction.update(await titleSelectionView(interaction.guildId, interaction.user.id));
  else if (action === "stats") await interaction.update(await statisticsView(interaction.guildId, interaction.user.id));
  else if (action === "achievements") await interaction.update(await achievementsView(interaction.guildId, interaction.user.id));
  else if (action === "hall") await interaction.update(await hallView(interaction.guildId));
  else if (action.startsWith("leaderboard:")) {
    const parts = action.split(":");
    const mode = parts.length === 3 && (parts[1] === "xp" || parts[1] === "votes") ? parts[1] : "xp";
    const periodValue = parts.length === 3 ? parts[2] : parts[1];
    const period = periodValue === "month" || periodValue === "week" ? periodValue : "lifetime";
    await interaction.update(await leaderboardView(interaction.guildId, period, mode));
  } else return false;
  return true;
}
