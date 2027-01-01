import { EmbedBuilder, Events, PermissionFlagsBits } from "discord.js";
import type { BotClient } from "../index.js";
import {
  claimMysticWandererAppearance,
  getActiveMysticWandererSchedule,
  getMysticWandererSettings,
  type MysticWandererCategory
} from "../services/mysticWandererService.js";
import { logError } from "../utils/logger.js";

const recentByGuild = new Map<string, string[]>();

const LINES: Record<MysticWandererCategory, string[]> = {
  banter: [
    "I have crossed seven realms today and still cannot remember why I entered this room.",
    "Another breeding project? At this rate the family tree will need its own forest.",
    "I was going to offer some ancient wisdom, but I seem to have misplaced it.",
    "A bold plan. I shall observe from a safe and suitably dramatic distance."
  ],
  random: [
    "Important discovery: the dodo knows more than it lets on.",
    "I have decided that today feels suspiciously like a Tuesday. Even if it isn't.",
    "Has anyone seen my map? It keeps leading me to the snack cupboard.",
    "Today's wisdom: never challenge a dodo to a staring contest."
  ],
  recognition: [
    "Now that's the spirit! The Realm is a little brighter today.",
    "A fine moment for the chronicles. Someone fetch the imaginary quill!",
    "Kindness spotted in the wild. A rare and wonderful form of magic.",
    "Well done, traveler! Even the stars appear impressed."
  ],
  mystery: [
    "The stars are behaving strangely tonight. Or perhaps I am reading them upside down.",
    "I heard a whisper beyond the veil. It sounded suspiciously like someone asking for snacks.",
    "A curious thing is happening in the Realm. I shall investigate immediately after this nap.",
    "Somewhere, a very confused dodo has just made an important decision."
  ]
};

const SERIOUS_CONTENT = /\b(ban(?:ned)?|moderation|staff complaint|appeal|report|ticket|support|grief|grieving|death|dead|injur(?:y|ed)|scam|stolen|hack(?:ed|ing)?|abuse|harass(?:ment)?|refund|payment issue|crash|broken|bug report)\b/i;
const SERIOUS_CHANNEL = /\b(admin|staff|mod|moderation|support|ticket|log|report|appeal|council)\b/i;
const RECOGNITION_CONTEXT = /\b(thanks|thank you|congrats|congratulations|finally|we did it|got it|that helped|nice work|well done)\b/i;
const BANTER_CONTEXT = /\b(goodnight|good night|bed|sleep|breeding|breed|dodo|family tree)\b/i;

function chooseLine(guildId: string, category: MysticWandererCategory) {
  const recent = recentByGuild.get(guildId) ?? [];
  const options = LINES[category].filter(line => !recent.includes(line));
  const pool = options.length ? options : LINES[category];
  const line = pool[Math.floor(Math.random() * pool.length)];
  recentByGuild.set(guildId, [...recent, line].slice(-10));
  return line;
}


function buildHelpResponse() {
  const embed = new EmbedBuilder()
    .setColor(0x542080)
    .setAuthor({ name: "✦ WIZARDS, WARLOCKS & WITCHES  /  PLAYER GUIDE" })
    .setTitle("🧙 THE MYSTIC WANDERER")
    .setDescription(
      "*Greetings, traveler. I am the Wizards of Ark community companion — your guide to the Realm's player tools, adventures and community systems.*\n\n" +
      "**Open /realm** for your private player hub. A direct @mention in an approved summon channel displays this guide only; it never opens a panel."
    )
    .addFields(
      { name: "🧭 MY WOA JOURNEY", value: "Your community profile, Community XP, achievements, titles, personal statistics and Astral Selection.", inline: false },
      { name: "🔮 ARCANE REALM", value: "Create a Wizard, choose a class, equip gear and spells, collect Familiars, enter PvE Trials and follow the five-chapter Chronicle. Arcane progression is separate from Community XP and ARK progression.", inline: false },
      { name: "🪄 MERCHANT & CODEX", value: "Use RuneBound calculators and approved pricing guides, browse trader references, and read the Realm Codex for player instructions.", inline: false },
      { name: "🎟️ EVENTS & RITUALS", value: "Find giveaways, weekly hunts and community gatherings. Follow each live post for its entry, proof or RSVP instructions.", inline: false },
      { name: "🗳️ SUPPORT WOA", value: "Open the voting panel from /realm. Eligible ARK ASA Server Rankings votes earn 10 Community XP only after provider verification and account matching. Top Games votes are checked and claimed through the provider API after players return to the private panel; they never award Community XP.", inline: false },
      { name: "🏛️ COUNCIL", value: "**/council** is for authorized staff only. Occasional Wanderer appearances are limited to channels and schedules configured by the Council.", inline: false }
    )
    .setFooter({ text: "The Wizards of Ark  ✦  Your journey begins with /realm" });
  return { embeds: [embed], components: [] };
}

export function registerMysticWandererHandlers(client: BotClient) {
  client.on(Events.MessageCreate, async message => {
    const botId = client.user?.id;
    if (!message.guildId || message.author.bot || message.webhookId || !botId) return;

    try {
      const settings = await getMysticWandererSettings(message.guildId);
      const directlySummoned = message.mentions.users.has(botId);

      // Only server administrators may summon the Wanderer with a direct @mention.
      // The approved summon-channel list remains an additional gate.
      if (directlySummoned) {
        if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) return;
        if (!settings.enabled || !settings.summonChannelIds.includes(message.channelId)) return;
        // A message mention is not a Discord interaction, so it cannot open an ephemeral panel.
        // Keep this response informational only; players open their private controls with /realm.
        await message.reply({
          ...buildHelpResponse(),
          allowedMentions: { parse: [], repliedUser: false }
        });
        return;
      }

      if (!settings.enabled) return;
      const activeSchedule = settings.schedules.length
        ? getActiveMysticWandererSchedule(settings, message.channelId)
        : null;
      if (settings.schedules.length ? !activeSchedule : !settings.channelIds.includes(message.channelId)) return;
      if (SERIOUS_CONTENT.test(message.content)) return;
      const channelName = "name" in message.channel && typeof message.channel.name === "string" ? message.channel.name : "";
      if (SERIOUS_CHANNEL.test(channelName)) return;

      const enabled = settings.interactionTypes.filter((value): value is MysticWandererCategory =>
        value === "banter" || value === "random" || value === "recognition" || value === "mystery"
      );
      const appearanceChance = activeSchedule?.chancePercent ?? settings.attemptChance;
      if (!enabled.length || Math.random() * 100 >= appearanceChance) return;

      let category: MysticWandererCategory | undefined;
      if (RECOGNITION_CONTEXT.test(message.content) && enabled.includes("recognition")) category = "recognition";
      else if (BANTER_CONTEXT.test(message.content) && enabled.includes("banter")) category = "banter";
      else {
        const ambient = enabled.filter(value => value === "random" || value === "mystery");
        const pool = ambient.length ? ambient : enabled;
        category = pool[Math.floor(Math.random() * pool.length)];
      }
      if (!category || !(await claimMysticWandererAppearance(message.guildId, message.channelId))) return;

      await message.reply({
        content: chooseLine(message.guildId, category),
        allowedMentions: { parse: [], repliedUser: false }
      });
    } catch (error) {
      logError("Mystic Wanderer message handler failed.", error, {
        guildId: message.guildId,
        channelId: message.channelId,
        messageId: message.id
      });
    }
  });
}
