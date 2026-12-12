# Slack essentials: design and roadmap

## Intent

Clask should feel like Slack for a small team (up to about 100 people): the same layout, the same message behaviours, the same keyboard habits. The owner asked for "essential features and UI/UX that look like Slack" and opted out of further questions, so the calls below are mine and are marked as such.

## Goals

- Slack-like look and layout (aubergine sidebar, light content pane, message rows with avatars, grouping, day dividers, hover toolbar).
- Slack-like essentials: unread state, mentions, members and private channels, threads, reactions, direct messages, presence and typing, quick switcher, search, file uploads.
- Every milestone ships independently, passes CI, and keeps production deployable.

## Non-goals

Huddles and calls, workflows and apps, channels shared between workspaces, multiple workspaces, email notifications, mobile apps, enterprise admin, rich-text editor (Markdown-ish text only).

## Anti-goals

Copying Slack's name, logo or trademarked assets. Heavy dependencies for things the platform does (no component library, no state library). Breaking the existing realtime path or the single-binary footprint (about 120 MiB RAM idle).

## Constraints

Laravel for Rust 0.3 (pinned), Inertia + React + TypeScript + Tailwind 4, Postgres, Reverb. Production is one small host (2 CPUs, 3.8 GiB shared), reached through a Cloudflare Tunnel. Deploys are a manual step that needs the owner's OK.

## Approaches considered

1. **Look first, then features, in six milestones (chosen).** The look is most of "feels like Slack", costs no backend risk, and every later feature lands in a UI that already has the right slots (sidebar sections, message toolbar, right-hand panel).
2. Features first, restyle at the end. Rejected: every feature would be built twice (once plain, once styled).
3. One big rewrite on a long-lived branch. Rejected: nothing shippable for weeks, and the hardest bugs (realtime, unread) need production feedback.

## Milestones (my order, mine to change)

| # | Milestone | Main pieces |
| --- | --- | --- |
| M1 | Slack look and message UX | Design tokens, aubergine sidebar with sections, channel header, avatars, message grouping, day dividers, hover toolbar, composer, inline formatting (bold, italic, code, links, code blocks), scroll anchoring and "new messages" pill |
| M2 | Members and profiles | Browse and join channels, add people to private channels, member list, leave channel, channel topic edit, invite link UI for admins, change password and profile name |
| M3 | Unread and mentions | `last_read` per member, unread badges and bold names, `<@id>` mention tokens with autocomplete, mention highlight and badge, per-user realtime channel, tab title count |
| M4 | Reactions and threads | Emoji reactions (small fixed set plus picker), thread replies in a right panel with reply counts |
| M5 | Direct messages, presence, typing | DMs as two-person private channels, presence dots, typing indicator, Cmd+K quick switcher |
| M6 | Search and files | Postgres full-text search with filters, file uploads with image previews |

## Decisions I made (owner can overrule)

- **Visual identity:** aubergine sidebar `#3F0E40`, light content pane, green presence dot, our own wordmark. Colours and layout echo Slack, assets do not.
- **Mentions on the wire:** the body stores `<@userId>` tokens, rendered as `@Name` from the workspace member list shared with every page. Renames do not break old messages, and names with spaces are not a problem.
- **DMs:** a channel row with `is_dm = true` and exactly two members, so messages, unread, realtime and search reuse the channel code.
- **Markdown:** a small safe renderer (bold, italic, strike, inline code, code block, links, quotes). Message bodies stay plain text in the database; rendering is client-side and never uses `dangerouslySetInnerHTML`.
- **Realtime:** one private channel per user (`user.{id}`) carries unread and mention events; one presence channel per workspace carries presence.

## Left to the builder

Exact component split, migration naming, emoji set, keyboard shortcut list beyond Cmd+K and Escape, empty states, copy.

## Done means

For each milestone: Rust tests, vitest, clippy, `vp check` and `tsc` pass; the e2e spec still passes against a fresh stack; the new behaviour has a test; the UI was opened in a real browser and checked at desktop and phone widths.
