# 🔮 The Mystic Wanderer

The Mystic Wanderer is the official Wizards of Ark (WoA) Discord companion. It brings the player Realm Portal, community progression, voting, giveaways, weekly hunts, events, RuneBound merchant references and the Arcane Realm RPG into one panel-first experience. Council tools are kept separate from player controls.



## ✨ What It Does

- 🔮 **Realm Panel** — Private player hub for My WoA Journey, Community XP, achievements, titles, personal statistics, Astral Selection, Sigils, giveaways, bounties, events, rewards and leaderboards.
- 🗳️ **Support WoA** — Voting links and verified vote tracking. Eligible ARK ASA Server Rankings votes can earn 10 Community XP after provider verification and account linking. Top Games opens the official WoA voting page directly. Players can link their Top Games username, vote on Top Games, then use the private panel to check and claim a provider-confirmed vote. Top Games totals are tracked separately and never award Community XP.
- 🧙 **The Mystic Wanderer** — Occasional, Council-configured community appearances and an informational @mention guide in approved summon channels.
- 🏛️ **High Council Panel** — Private admin controls for managing WoA community systems.
- 💎 **Sigils** — Balances, daily rewards, transaction history, and redemptions.
- 🎟️ **Giveaways** — Active giveaways with role-based eligibility and entry tracking.
- 👑 **Role-Restricted Giveaways** — A giveaway assigned to a role is visible only to members with that role, and eligibility is enforced when entering or redeeming.
- 📜 **Weekly Bounties** — Four-dino hunts with individually selected or randomized target stats using the fixed **40–50** range.
- 🏆 **Events** — Scheduled community events with title, time, description, optional notes, posting channel, optional notification role, and RSVP tracking.
- 🕐 **Admin Timezones** — Council members save their timezone once; scheduled times are interpreted using that timezone and displayed with Discord timestamps.
- 🧹 **Admin Cleanup** — Removes bot-authored Discord messages without deleting database records.

## 🧭 Panel-First Design

WoA is designed around interactive panels rather than a large collection of commands.

The bot's primary commands are:

- `/realm` — Opens the player Realm.
- `/council` — Opens the High Council panel for authorized administrators.

Most administration is handled through **buttons, select menus, and modals inside the Council panel**.

There are no separate slash commands for routine event or bounty administration. The bot is intentionally panel-first: players use `/realm`, while authorized staff use `/council`.

### Getting Help / Mentioning the Wanderer

A direct `@The Mystic Wanderer` mention in a Council-approved summon channel displays a short player guide. A mention does **not** open a panel or expose another player's profile. The current summon handler is administrator-gated; Council controls which channels are approved. The Wanderer's occasional banter, recognition and mystery appearances are separately restricted to channels and schedules configured by the Council.



## 🧙 The Mystic Wanderer — Player Guide

The Wanderer is the community companion and guide for Wizards of Ark. Use the panels rather than looking for a long list of commands:

- **`/realm`** — Open your private player hub and its community systems.
- **`/council`** — Open staff controls; access is restricted to authorized Council members.
- **@The Mystic Wanderer** — In an approved summon channel, a direct mention returns the informational guide. It does not open a panel. The current summon handler is limited to server administrators.

The Wanderer may also make occasional, light-hearted appearances, but only in channels and schedules explicitly configured by the Council. It does not spontaneously post across the server.

### Player-facing systems

- **My WoA Journey:** community profile, Community XP, achievements, titles, personal statistics and Astral Selection.
- **Arcane Realm:** a separate fantasy RPG with Wizard classes, equipment, spells, Familiars, PvE Trials, Chronicle story progression and its own Arcane XP/Sigils. Arcane progression is separate from WoA Community XP and ARK progression.
- **Merchant & Trade:** RuneBound calculators, approved pricing guides and trader references.
- **Events & Rituals:** giveaways, weekly hunts and community gatherings. Each live post controls its own entry, proof or RSVP process.
- **Support WoA:** voting links and verified vote status. Only a provider-verified, eligible ARK ASA Server Rankings vote linked to a Discord account earns the configured 10 Community XP. Top Games votes are checked and claimed through the provider API after the player returns to the private panel; they never award Community XP.
- **Realm Codex:** player-facing explanations of the Realm systems and how to use them.

Player controls are private to the player wherever the interaction supports ephemeral panels. Council oversight and administrative tools are separate from player-facing controls.

## 🎟️ Giveaways

WoA normally uses two community giveaway types:

1. **Server Member Giveaway** — Available to eligible members of the general server community.
2. **Supporter Giveaway** — Restricted to the selected supporter role.

Role restriction is enforced rather than being cosmetic:

- Restricted giveaways can be hidden from members who do not have the required role.
- Members without the required role cannot enter or redeem Sigils for that giveaway.
- Active giveaway messages display the current entry count rather than publicly listing every participant.

Existing giveaway entry records are preserved during normal administration and management actions.

## 📜 Weekly Bounties

Council members can create and manage the weekly hunt directly from the Council panel.

### Starting a Bounty

Council members can:

1. Choose the posting channel.
2. Select the notification role.
3. Enter exactly four dinos.
4. Add an optional bonus.
5. Choose each target stat or use **Randomize All & Post**.

Each selected bounty stat uses the fixed **40–50** target range.

### Ending a Bounty

The Council panel provides an **End Bounty** control. Council members select the specific active bounty they want to conclude rather than ending multiple bounties at once.

## 🏆 Events

Council members can create events with:

- Title
- Date/time
- Description
- Optional notes
- Posting channel
- Optional notification role

Admins save their timezone in Council Configuration, so a timezone does not need to be entered every time.

### Event RSVP

Public event posts include a **Going** RSVP button. RSVP information is tracked with the event record and displayed in the event post and Realm.

### Ending an Event

The Council panel provides an **End Event** control that opens a selector containing the active events. Council members choose the specific event they want to conclude.

When an event is ended:

- The event is marked as ended in storage.
- Existing RSVPs are preserved.
- The public event post is updated to show that the event has ended.
- RSVP controls are removed from the ended post.
- Further RSVP attempts are blocked.

## 🔮 Realm

Players open the Realm to access:

- 💎 Sigils
- 🎟️ Giveaways
- 📜 Bounties
- 🏆 Events
- 🎁 Rewards
- 🏅 Achievements
- 📊 Leaderboard
- 👤 Profile
- 🗳️ Support WoA voting panel

The goal is simple: **open the panel, choose a path, and let the system handle the rest.**

## 🏛️ High Council

Authorized Council members use the private Council panel to manage:

- Giveaways
- Bounties
- Events
- Sigil administration
- Configuration
- Admin timezone
- Bot-authored message cleanup

### Standardized Management Flow

Events and Bounties follow the same management pattern:

**Start → View active items → End → Select the specific item → Confirm completion**

This keeps administration consistent and prevents accidental bulk-ending of active community activities.

Posting destinations can be selected directly inside the Council workflow.

## 🪄 Licensed Trader Directory

The bot maintains the public trader roster automatically:

- The role must be named exactly `Licensed Trader`.
- The destination channel must be named exactly `approved-traders`.
- The directory is presented as one clean, book-style embed per page, with the WOA banner, active trader count, and shop sections grouped together.
- Each shop appears as a distinct, consistently spaced embed field, with its merchants listed directly beneath the heading; independent traders have their own section.
- Trader names are displayed without @mentions. Individual avatars are omitted to keep the single-embed layout clean.
- Council members can set or clear each trader's Tribe / Shop affiliation from the Licensed Traders panel; traders cannot edit their own listing.
- Previous / Next controls navigate the book when the roster spans multiple pages; shops stay together unless a shop roster is too large for one field.
- Role additions/removals, member joins/leaves, and trader profile/avatar changes trigger an update.
- Startup reconciliation rebuilds the roster and edits the existing directory messages instead of posting a fresh copy.

The bot needs **View Channel**, **Read Message History**, **Send Messages**, and **Embed Links** in `#approved-traders`. The privileged **Server Members Intent** must be enabled for the bot application in the Discord Developer Portal; the client already requests this intent in code.

## 🧹 Cleanup

The Council cleanup system can remove bot-authored Discord messages while leaving the underlying database records intact.

Cleanup is intended for Discord message housekeeping, not data deletion.

## 🧭 Design Principles

- **Simple for players.**
- **Powerful for Council.**
- **Panel-first administration.**
- **Role restrictions are enforced, not cosmetic.**
- **Discord timestamps stay viewer-friendly.**
- **Existing records are preserved during routine management.**
- **No gambling mechanics.**
- **Database records are never removed by message cleanup.**
- **WoA's arcane theme stays present without making the interface complicated.**

## 🚀 Development

Install dependencies:

```bash
npm install
```

Build the bot:

```bash
npm run build
```

Start the production build:

```bash
npm start
```

For local development:

```bash
npm run dev
```

Database changes are applied through reviewed, additive migrations. The bot never changes the production schema during startup.

Use separate PostgreSQL credentials in production:

- `DATABASE_URL` — runtime account for the bot, restricted to the required data operations (SELECT / INSERT / UPDATE / DELETE); it should not own tables or have schema-changing privileges.
- `DIRECT_DATABASE_URL` — migration-only account with the DDL privileges required to apply reviewed migrations. Prisma CLI uses this direct connection when it is configured. **Do not store this credential in the long-running bot service's Railway variables**; provide it only to a trusted one-off migration session/job.

Before a production migration, create a provider backup and verify that it can be restored to a separate database. Review the SQL, then run `npm run db:migrate:deploy` in a trusted one-off migration session with `DIRECT_DATABASE_URL` set. Do not expose the migration credential to the bot process. The bot process itself never applies migrations.

For a disposable local development database only, `npm run db:push:dev` can synchronize the full schema. **Never point that command at production.**

Deploy the registered slash commands:

```bash
npm run deploy
```

The bot's normal administrative workflows remain panel-based after command deployment.

## 🔐 Environment

Configure the required Discord and PostgreSQL environment variables in the deployment environment.

Never commit secrets, bot tokens, database credentials, or private keys to the repository. The tracked environment template is `.env.example`; local `.env` files are ignored.

ARK ASA vote polling configuration (only enable after the additive migration is applied):

- `WOA_VOTING_GUILD_ID` — exact Discord guild receiving vote XP; must be in `GUILD_IDS` or the configured `ALLOWED_GUILD_IDS`.
- `ARKASA_SERVER_SLUG` — WoA listing slug; defaults to `thewizardsofark`.
- `ARKASA_VOTE_API_KEY` — private API key from the ARK ASA Server Rankings dashboard. The bot polls verified votes every 30 seconds and resolves linked EOS IDs to Discord accounts.
- `TOP_GAMES_API_KEY` — Top-Games server token. The bot uses it only server-side for username vote checks and claims after a player requests a check from their private voting panel.

The poller stores its `last_id` cursor in the existing PostgreSQL database, records provider vote IDs idempotently, and awards **10 Community XP** only when a vote is verified, unclaimed, within the provider's two-hour reward window, and linked to a Discord account. It claims the provider vote only after the XP transaction commits; failed provider claims are retried without awarding XP twice. Votes without a verified Discord identity never receive XP. The current ARK ASA integration uses authenticated provider polling; it does not depend on a webhook. Top Games uses the provider's username check-and-claim API after a player returns to the private voting panel and requests verification. A vote is recorded only after Top Games reports an unclaimed vote and confirms the claim; clicks and redirects are never counted. The username is self-declared and is not proof of ownership of a Top Games account, so Top Games totals remain separate from Discord identity rewards and never award Community XP. The Top Games listing permits one vote every two hours; keep the bot's cooldown aligned with the provider.

---

**The Wizards of Ark**  
*Wizards, Warlocks & Witches — welcome to the Realm.* 🔮


## Automatic Arcane Riddles

Automatic riddles are off by default. Enable them with these environment settings:

- `RIDDLE_AUTO_ENABLED=true` — turns the scheduler on.
- `RIDDLE_AUTO_CHANNEL_ID=<discord-channel-id>` — channel where automatic riddles are posted.
- `RIDDLE_AUTO_INTERVAL_MINUTES=360` — minimum interval between scheduler checks; defaults to 6 hours and cannot be set below 15 minutes.
- `RIDDLE_AUTO_REWARD_MIN=50` and `RIDDLE_AUTO_REWARD_MAX=100` — randomized Sigil reward range.

The scheduler will not post while another riddle is active. It also keeps the existing shuffle/archive protection so recently used answers are avoided.

Automatic riddles use the hardened Arcane Scribe path: explicit answer-question lines are removed before posting, and progressive hints are intentionally interpretive rather than map/species/mechanic reveals.

