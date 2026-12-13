# M2 to M6: contracts and task order

Design and decisions live in `../specs/2026-12-12-slack-essentials-design.md`. This file fixes the contracts so later milestones fit earlier ones. Every task is TDD: failing test, minimal code, green, commit. Rust tests under `tests/`, pure client logic under `resources/js/lib/*.test.ts` (vitest runs in node, no DOM), UI checked in a real browser at 1440 and 390 px.

## Shared props (every Inertia page)

`user {id,name}`, `workspace`, `channels [{id,name,isPrivate}]` (no DMs), `members [{id,name,role}]` (whole workspace, for mentions, member list, DM picker), later `dms [{id,name,userId,userName}]`, `unread {channelId: {count,mentions}}`, `emoji [string]`, `isAdmin bool`.

## M2 Members and profiles

| Route | Handler | Rule |
| --- | --- | --- |
| `GET /channels` | `channels::index` | public channels of the workspace with `memberCount`, `isMember` |
| `PATCH /channels/{channel:name}` | `channels::update` | `topic` (max 250); channel members or workspace admin |
| `POST /channels/{channel:name}/members` | `channel_members::store` | join self (public only) |
| `POST /channels/{channel:name}/invitations` | `channel_invitations::store` | `{user_id}`; actor must be a member, target in the workspace; 204 |
| `DELETE /channels/{channel:name}/members` | `channel_members::destroy` | leave self; 204 |
| `GET /members` | `members::index` | page `members/Index`: people list, admin sees invite form |
| `POST /invites` | `invites::store` | admin only; JSON `{url}`; 7 day token |
| `GET /settings` | `settings::show` | page `settings/Show` |
| `PATCH /settings/profile` | `profiles::update` | `name` |
| `PUT /settings/password` | `passwords::update` | `current_password`, `password`, `password_confirmation` |

`channels/Show` props add `members [{id,name}]` of that channel. Channel members list in a right-hand panel (`SidePanel`, reused by threads).

## M3 Unread and mentions

- Migration: `channel_members.last_read_message_id` (nullable bigint), backfilled to each channel's newest message id so history is not unread.
- Join sets it to the channel's newest id. `channels::show` marks read (newest id, replies included) before render, so shared `unread` already excludes the open channel.
- `unread[channelId] = {count, mentions}`: `count` = messages (not replies, not mine, not deleted) with `id > last_read`; `mentions` = messages (replies included) containing `<@myId>` with `id > last_read`.
- `POST /channels/{channel:name}/read` `{message_id}` -> 204, only moves forward.
- Client subscribes to `channel.{id}` for every joined channel (`UnreadProvider`): increments unseen messages, mentions by token match, skips the open channel while the tab is visible (posts read, debounced).
- `lib/mentions.ts`: `encodeMentions("hi @Grace Hopper", members)` -> `hi <@7>`; `decodeMentions` reverse for the edit box; `mentions(body, userId)`.
- `format.ts` adds inline `{type:'mention', userId}`; renders `@Name` chip, a row mentioning me gets a tinted background.
- Tab title: `(n) ` for mentions, `* ` for unread, kept by a `MutationObserver` on `<title>`.

## M4 Reactions and threads

- `reactions(message_id, user_id, emoji)` unique on all three. `POST /messages/{message}/reactions {emoji}` (idempotent add), `DELETE /messages/{message}/reactions/{emoji}`. Emoji must be in `emoji::ALLOWED` (single list, sent to the client as shared prop `emoji`).
- `MessageView` gains `reactions [{emoji,userIds}]`, `parentId`, `replyCount`, `lastReplyAt`. Event `ReactionsChanged {messageId, channelId, reactions}` carries the whole new state (idempotent).
- `messages.parent_id` nullable self reference. Channel timeline lists roots only. `GET /messages/{message}/replies` -> `{root, replies}`; `POST /messages/{message}/replies {body}` (root must be a root, member of channel). `MessageCreated` carries `parentId`; client bumps the root's `replyCount`. `MessageDeleted` carries `parentId`.

## M5 DMs, presence, typing, switcher

- `channels.is_dm`. DM name `dm-{lowId}-{highId}`, private, exactly the two members; `POST /dms {user_id}` finds or creates and redirects to the channel. Not allowed with yourself. Public listings and browse exclude DMs; a DM is never joinable by anyone else.
- Private broadcast channel `user.{id}` (auth: own id). Event `ChannelsChanged` on DM creation or being added to a private channel; client reloads `channels,dms,unread`.
- Presence channel `workspace.{id}` (auth: workspace member, member data `{id,name}`); client tracks online ids, shows a green dot.
- Typing: client whisper `typing` on `channel.{id}`, 3 s expiry, "Name is typing…". Only if the Reverb build supports client events; otherwise deferred.
- Cmd/Ctrl+K quick switcher: `lib/switcher.ts` `rank(query, items)`, channels + DMs + people.

## M6 Search and files

- `GET /search?q=&channel=` page `search/Index`; Postgres `to_tsvector('simple', body) @@ websearch_to_tsquery('simple', q)` with a GIN index; only channels the user can view; newest first, 20 per page by `before`.
- Files: `attachments(message_id nullable, user_id, workspace_id, path, name, content_type, size)`. `POST /channels/{channel:name}/files` multipart `file` (max 10 MB, channel members only) -> `{id,name,size,contentType,isImage}`; the message `POST` accepts `attachment_ids` (own, unattached). `GET /files/{attachment}`: viewers of the message's channel (or the uploader while unattached); inline only for png/jpeg/gif/webp sniffed from bytes, everything else `attachment` disposition plus `nosniff`.
- `MessageView` gains `attachments`.

## Done means

Per milestone: `cargo test`, clippy, fmt, `npm test`, `npm run check`, `types:check`, build, impeccable detect clean, browser check at both widths, e2e against compose. Rulings and deferred minors go to the ledger.
