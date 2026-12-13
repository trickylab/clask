# M1: Slack look and message UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Restyle the shell, message list and composer to look and behave like Slack, with no backend change.

**Architecture:** Design tokens in `app.css` `@theme`; pure logic (formatting, grouping, avatars) in `resources/js/lib/*.ts` with vitest; presentational React in `components/`. Existing realtime, pagination and e2e selectors keep working.

**Tech Stack:** React 19, Inertia 3, Tailwind 4, vitest (via `vp test`).

**Spec:** `docs/superpowers/specs/2026-12-12-slack-essentials-design.md` (milestone M1)

## Global Constraints

- No new dependencies. Message bodies render as React nodes only; never `dangerouslySetInnerHTML`.
- Keep e2e selectors: `getByRole('list', { name: 'Messages' })`, `#composer`, sidebar link `general` (exact), buttons `Join #general`, `Sign in`, `Create account`.
- Contrast: body text at least 4.5:1, large text at least 3:1.
- Light content pane, aubergine sidebar; own wordmark, no Slack assets.
- Icons are authored SVG paths in one stroke style; no emoji or glyphs as icons.

## Review Focus

- A `*` in prose like `2 * 3 * 4` must stay literal (opener followed by a space).
- `snake_case_name` must not turn italic (intra-word underscores).
- `javascript:alert(1)` must never become a link; only `http(s)` links.
- Unclosed markers (`*bold`) stay literal; an empty body never crashes the parser.
- Loading older messages must not jump the scroll position.
- A new message while scrolled up must not yank the view; it shows a "New messages" pill.
- Messages from one author within 5 minutes group; a new day always breaks the group.

---

### Task 1: Tokens, icons, avatar, shell restyle

**Files:** Modify `resources/css/app.css`, `resources/js/layouts/AppShell.tsx`, `resources/js/layouts/AuthCard.tsx`, `resources/js/pages/Home.tsx`, `resources/js/pages/auth/{Login,Register}.tsx`, `resources/js/components/Field.tsx`. Create `resources/js/components/Icon.tsx`, `resources/js/components/Avatar.tsx`, `resources/js/lib/avatar.ts`, `resources/js/lib/avatar.test.ts`.

**Interfaces:**
- Produces: `initials(name: string): string` (first letter of the first two words, uppercased, `?` when empty); `avatarColor(userId: number): string` (a Tailwind `bg-*` class from a fixed palette, `id % palette.length`); `<Icon name={IconName} size?: number />`; `<Avatar userId={number} name={string} size?: number />`.
- Tokens (Tailwind classes): `bg-sidebar`, `bg-sidebar-hover`, `bg-sidebar-active`, `text-sidebar-text`, `text-sidebar-muted`, `text-ink`, `text-ink-muted`, `border-line`, `bg-wash`, `text-link`, `bg-send`.

- [ ] **Step 1: Failing tests** in `avatar.test.ts`: `initials('Ada Lovelace') === 'AL'`, `initials('  grace ') === 'G'`, `initials('') === '?'`, `avatarColor(1) === avatarColor(1 + palette length)`, `avatarColor(1) !== avatarColor(2)`.
- [ ] **Step 2: Run** `npm test`, expect FAIL.
- [ ] **Step 3: Implement** `lib/avatar.ts`, tokens, `Icon`, `Avatar`; restyle the shell (aubergine sidebar, workspace header, section label, active item `bg-sidebar-active`, user footer with avatar), auth pages and Home on the light theme.
- [ ] **Step 4: Run** `npm test && npm run types:check && npm run check`, expect PASS.
- [ ] **Step 5: Commit** `feat: slack-style design tokens, icons, avatar and shell`.

### Task 2: Safe message formatting

**Files:** Create `resources/js/lib/format.ts`, `format.test.ts`, `resources/js/components/FormattedText.tsx`.

**Interfaces:**
- Produces: `type Inline = {type:'text';text:string} | {type:'bold'|'italic'|'strike';children:Inline[]} | {type:'code';text:string} | {type:'link';href:string}`; `type Block = {type:'paragraph';children:Inline[]} | {type:'quote';children:Inline[]} | {type:'codeblock';text:string}`; `parse(body: string): Block[]`; `<FormattedText body={string} />`.
- Syntax is Slack's: `*bold*`, `_italic_`, `~strike~`, `` `code` ``, fenced ```` ``` ````, lines starting `> `, bare `http(s)://` URLs.

- [ ] **Step 1: Failing tests** covering every Review Focus line above plus: nesting (`*a _b_ c*`), code content is not parsed, trailing `.` `,` `)` trimmed from URLs, fenced block keeps newlines, consecutive `> ` lines form one quote, empty string returns `[]`.
- [ ] **Step 2: Run** `npm test`, expect FAIL.
- [ ] **Step 3: Implement** a hand-written scanner: an opener needs start-of-text or whitespace/`(` before it and a non-space after it; the closer needs a non-space before it and no letter or digit after it; markers never span a newline.
- [ ] **Step 4: Run** `npm test`, expect PASS.
- [ ] **Step 5: Commit** `feat: safe slack-style message formatting`.

### Task 3: Timeline grouping

**Files:** Create `resources/js/lib/timeline.ts`, `timeline.test.ts`.

**Interfaces:**
- Produces: `type TimelineItem = {kind:'day';key:string;label:string} | {kind:'message';message:Message;grouped:boolean}`; `buildTimeline(messages: Message[], now?: Date): TimelineItem[]` (input ascending by id); `dayLabel(date: Date, now: Date): string` (`Today`, `Yesterday`, else `Monday, December 8`, with the year when it differs from `now`).
- `grouped` is true when the previous item is a message by the same `userId`, on the same local day, at most 5 minutes earlier.

- [ ] **Step 1: Failing tests:** same author within 5 min groups; 6 min does not; different author does not; a day change inserts one `day` item and breaks the group; labels `Today`/`Yesterday`/dated; empty input gives `[]`. Build dates with `new Date(y, m, d, h, min)` so tests are timezone-independent.
- [ ] **Step 2: Run** `npm test`, expect FAIL.
- [ ] **Step 3: Implement** `timeline.ts`.
- [ ] **Step 4: Run** `npm test`, expect PASS.
- [ ] **Step 5: Commit** `feat: message timeline grouping and day dividers`.

### Task 4: Message list rewrite

**Files:** Modify `resources/js/components/MessageList.tsx`. Create `resources/js/hooks/useStickToBottom.ts`.

**Interfaces:**
- Consumes: `buildTimeline`, `FormattedText`, `Avatar`, `Icon`.
- Produces: `useStickToBottom(messages: Message[], currentUserId: number): { ref: RefObject<HTMLOListElement>; unseen: number; scrollToBottom: () => void }`. Behaviour: on mount scroll to bottom; a new last message scrolls to bottom when the user is within 80px of it or sent it, otherwise increments `unseen`; a prepended page keeps the visual position (adjust `scrollTop` by the `scrollHeight` delta); reaching the bottom clears `unseen`.
- Props of `MessageList` unchanged. The list keeps `aria-label="Messages"`.

- [ ] **Step 1:** Rows: 36px avatar, bold name and time, `(edited)`, grouped rows show the time on hover in the gutter, hover background, hover toolbar (edit and delete icon buttons, own messages only, visible on hover and focus-within), inline editor (Enter saves, Shift+Enter newline, Escape cancels), two-step delete (`Delete`, then `Confirm delete` / `Cancel`), day dividers, "Load older messages" button, "New messages" pill.
- [ ] **Step 2:** Verify in a browser (Task 6). Pure logic is covered by Tasks 2 and 3.
- [ ] **Step 3: Run** `npm test && npm run types:check && npm run check`.
- [ ] **Step 4: Commit** `feat: slack-style message list with scroll anchoring`.

### Task 5: Composer and channel header

**Files:** Modify `resources/js/components/Composer.tsx`, `resources/js/pages/channels/Show.tsx`.

- [ ] **Step 1:** Composer: rounded bordered box, textarea grows to about 8 lines, bottom row with a hint (`Shift + Enter for a new line`) and a green Send button (disabled and muted when empty), `#composer` id and placeholder `Message #name` kept, IME-safe Enter kept.
- [ ] **Step 2:** Header: `#name` or lock icon, topic under it, bottom border; connection banners restyled for the light theme; Join bar restyled.
- [ ] **Step 3: Run** `npm test && npm run types:check && npm run check && npm run build`.
- [ ] **Step 4: Commit** `feat: slack-style composer and channel header`.

### Task 6: Verify in a real browser and run the e2e

- [ ] **Step 1:** Run the dev stack, seed, open `#general` at 1440px and 390px, send 60 messages, check grouping, day divider, scrolling, formatting, edit, delete, pill, and loading older. Run `impeccable detect --json --changed` and fix findings.
- [ ] **Step 2:** `cargo test && cargo clippy --all-targets` (unchanged backend, still must pass) and the compose e2e from `docs/deploy.md`.
- [ ] **Step 3: Commit** any fixes `fix: m1 verification findings`.
