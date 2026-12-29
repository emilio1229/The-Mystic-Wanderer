# WoA Community Progress Privacy

## Player-facing Realm panel

- **My WoA Journey** is private and always resolves the profile using the interacting Discord user's ID.
- Players can view their own progression summary, XP statistics, achievements, and unlocked display titles.
- The player-facing panel does not offer a member picker, player search, or another member's profile.
- Player-facing buttons must never accept a target user ID from a component payload. Resolve the profile owner from the authenticated interaction user.

## Public community recognition

- **Hall of Legends** remains public.
- Lifetime, monthly, and weekly leaderboards remain public community features.
- Leaderboards are rankings only; they are not an entry point to another player's full profile or activity history.
- Public leaderboard fields should remain limited to the ranking presentation already approved for the feature.

## High Council

- Player progression lookup lives under **/council → Realm Management → Player Progression Lookup**.
- The Council command and all Council component interactions are gated by `isCouncilMember`.
- The Council lookup may select a server member and display their progression, ranks, XP totals, selected title, and recent XP activity.
- Council lookup remains in the ephemeral Council panel.

## Deferred

- Player ID cards are not part of this implementation.
- Do not add public profile cards, card previews, or card-generation controls until separately approved.
