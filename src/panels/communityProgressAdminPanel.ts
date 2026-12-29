import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  UserSelectMenuBuilder,
  type Interaction
} from "discord.js";
import { getCommunityProfile } from "../services/communityProgressService.js";

const PREFIX = "woa:council:community-progress";
const PURPLE = 0x542080;

function button(label: string, action: string, style = ButtonStyle.Secondary) {
  return new ButtonBuilder().setCustomId(PREFIX + ":" + action).setLabel(label).setStyle(style);
}
function xp(value: number | bigint) { return Number(value).toLocaleString("en-US") + " XP"; }
function realmBackButton() { return new ButtonBuilder().setCustomId("woa:council:menu:realm").setLabel("◀ Realm Management").setStyle(ButtonStyle.Secondary); }

function searchView() {
  const select = new UserSelectMenuBuilder()
    .setCustomId(PREFIX + ":member")
    .setPlaceholder("Choose a WoA member to inspect")
    .setMinValues(1)
    .setMaxValues(1);
  return {
    embeds: [new EmbedBuilder().setColor(PURPLE)
      .setAuthor({ name: "✦ WIZARDS OF ARK  /  HIGH COUNCIL" })
      .setTitle("🔎 PLAYER PROGRESSION LOOKUP")
      .setDescription("Search for a server member to inspect their private WoA Journey. This staff-only view includes progression and recent XP activity.")
      .setFooter({ text: "THE HIGH COUNCIL  ✦  PLAYER RECORDS ARE STAFF-ONLY" })],
    components: [
      new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(select),
      new ActionRowBuilder<ButtonBuilder>().addComponents(realmBackButton())
    ]
  };
}

async function memberView(guildId: string, userId: string) {
  const data = await getCommunityProfile(guildId, userId);
  const p = data.progress;
  const recent = data.recent.length
    ? data.recent.slice(0, 8).map(item => "• **+" + item.amount + " XP** — " + item.details + " · <t:" + Math.floor(item.createdAt.getTime() / 1000) + ":R>").join("\n")
    : "No XP activity recorded yet.";
  const embed = new EmbedBuilder().setColor(PURPLE)
    .setAuthor({ name: "✦ WIZARDS OF ARK  /  CONFIDENTIAL COUNCIL VIEW" })
    .setTitle("🪄 " + data.name)
    .setDescription("**" + (data.title || p.tier) + "**\n" + p.tier + " · Level " + p.level + "\n\n" +
      "▰".repeat(Math.round(p.percent / 100 * 12)) + "▱".repeat(12 - Math.round(p.percent / 100 * 12)) +
      " **" + p.percent + "%** to Level " + (p.level + 1))
    .addFields(
      { name: "✦ Lifetime XP", value: xp(data.profile.totalXp), inline: true },
      { name: "🏆 Lifetime Rank", value: data.lifetimeRank ? "#" + data.lifetimeRank : "Unranked", inline: true },
      { name: "🌙 Monthly XP", value: xp(data.monthlyXp), inline: true },
      { name: "📅 Weekly XP", value: xp(data.weeklyXp), inline: true },
      { name: "📜 Selected Title", value: data.title || p.tier, inline: true },
      { name: "XP Remaining", value: xp(p.remaining), inline: true },
      { name: "Recent XP Activity", value: recent.slice(0, 1024), inline: false }
    )
    .setFooter({ text: "Confidential • Visible only to authorized High Council members" });
  if (data.avatarUrl) embed.setThumbnail(data.avatarUrl);
  return {
    embeds: [embed],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(
      button("🔎 Search Another Player", "search", ButtonStyle.Primary),
      realmBackButton()
    )]
  };
}

export async function handleCommunityProgressAdminInteraction(interaction: Interaction) {
  if (!interaction.isMessageComponent() || !interaction.customId.startsWith(PREFIX + ":")) return false;
  if (!interaction.guildId) {
    if (interaction.isButton()) await interaction.reply({ content: "Use this Council control inside the WoA server.", flags: MessageFlags.Ephemeral });
    return true;
  }
  const action = interaction.customId.slice((PREFIX + ":").length);
  if (interaction.isUserSelectMenu() && action === "member") {
    await interaction.update(await memberView(interaction.guildId, interaction.values[0]));
    return true;
  }
  if (!interaction.isButton()) return true;
  if (action === "search") await interaction.update(searchView());
  else if (action === "back") await interaction.update({
    embeds: [new EmbedBuilder().setColor(PURPLE).setTitle("🏛️ REALM MANAGEMENT")
      .setDescription("Choose an administration control.")],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button("🔎 Player Progression Lookup", "search", ButtonStyle.Primary), button("◀ Council", "back"))]
  });
  else return false;
  return true;
}

export function buildCommunityProgressAdminEntry() {
  return searchView();
}
