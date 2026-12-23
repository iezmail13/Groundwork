Restyle the Groundwork Work app to match the two reference screenshots (Programs page, light and dark), and add three things: a Whiteboards section, a Chat section, and a browser-style tab strip along the top. Do not build anything for a separate Finance app. Leave the existing "Finances" sidebar item and route untouched, and add no "Your apps" card, "All apps" link or Hub.

## Before you code
Read CLAUDE.md, AGENTS.md and docs/BRIEF.md. This task conflicts with several standing rules, so first record each of the following in docs/decisions.md, then build:
1. Colour: replace the navy/bone-only rule with the token set below (cobalt brand, meaning colours red/orange/green/blue, per-person cursor colours). Keep the contrast check in lib/theme/theme.ts at 4.5:1 for text.
2. Fonts: headings use IBM Plex Sans Condensed (Regular, Medium, SemiBold, Bold, loaded locally via next/font/local from the supplied files). Body text stays Source Sans 3. Archivo is dropped.
3. Icons: Phosphor via @phosphor-icons/react replaces lucide-react. Active nav and tab icons use the fill weight, badges use bold, everything else regular.
4. New tables for whiteboards and chat, with RLS and pgTAP coverage as the rules require.
5. Viewer role: add a `viewer` role that is read-only. Chat and whiteboards honour it.
Run `npm run check:labels` throughout. Every label goes through `t()`.

## Reference screenshots (in design-handoff/screenshots/)
Look at these before coding. They are mockups with invented data, not the final UI. Match the look and structure, not the sample content.
- 01-programs-tabs-light.png and 02-programs-tabs-dark.png: the target shell and style for EVERY page. Sidebar, tab strip, top bar, page header, tabs, filter pills, ruled table, progress bars and status badges. Ignore the "Your apps / Finance" card and "All apps" link in these images; they are out of scope.
- 03-whiteboards-list-light.png and 04-whiteboards-list-dark.png: the Whiteboards list page.
- 05-whiteboard-live-light.png and 06-whiteboard-live-dark.png: a live board with coloured cursors and the presence list.
- 07-chat-light.png and 08-chat-dark.png: the full-screen Chat workspace with its own tab strip.
Fonts are in design-handoff/fonts/ (IBM Plex Sans Condensed, OFL licence). Copy them into the app and load them with next/font/local.

## Design tokens (light / dark)
- bg #FFFFFF / #1E1D1B; panel #FFFFFF / #262624; alt #F6F7FC / #2B2A27; rule #E1E5F0 / #3A3936
- ink #1F1E1D / #F3F1EC; muted #5B6178 / #A8A59D
- brand cobalt #3B5BDB / #8EA2F5; brand tint #EEF1FD / #2B3150
- ok #1F7A4D / #4CC38A; warn #C2410C / #FFA94D; bad #DC2626 / #FF6B6B; risk #FF922B / #FFA94D
- Cursor colours: #3B5BDB, #C2328F, #0B7A7C, #7048E8, #8A5A2B, #4B5563, each with a lighter dark variant. Assign one per editor on a whiteboard.
- Dark mode is a warm near-black charcoal, never navy. No drop shadows. Use 1px rules, rounded corners (12px panels, pill badges), and border or translate for interaction.
- Meaning colours are fixed: red is clearly red, green is green, charts default to blue. Do not make them themeable.

## Layout (see the screenshots)
- Left sidebar: org name and role at the top, then Dashboard, Programs, Tasks, Calendar, Documents, Whiteboards, Attendance, Discussions, Chat, Reports. Active item has a tint background, brand-coloured filled icon and bold label. Count pills on the right. Settings and the signed-in user's name sit at the bottom.
- Top of the main area: a tab strip (below), then a bar with a search field (Ctrl K), a "Quick add" outlined button with a chevron, a help button, a notification bell with a count, and the user avatar.
- Page header: small muted summary line, a large condensed page title, an outlined "Filter" text button and one filled primary action (verb plus noun, for example "Add program"). Only one filled primary per page.
- Under the header: underlined tabs with counts (All 7, Active 5...), then pill filters (All leads, Mine, Needs attention), then one ruled table inside a bordered panel.

## Tab strip (navigable open pages)
- Sits above the top bar like browser tabs. Each tab shows an icon, the page name and a close button. Dashboard is pinned with no close button. The active tab is raised, has a 1px border, a filled brand-coloured icon and bold text. Inactive tabs are muted. A "+" button opens a page picker.
- Navigating from the sidebar opens or focuses that page's tab. Closing a tab moves focus to its neighbour. Open tabs persist per user in localStorage.
- Accessibility: role="tablist", role="tab", aria-selected, arrow-key navigation, visible focus ring, 44px targets on touch.
- Avatars and tab icons have a plain 1px rule border. No coloured outlines. The only coloured rings are whiteboard cursors and presence.

## Status and progress
- Progress bars: one colour (brand cobalt), outlined, with the percentage as text. The bar never changes colour.
- Status is a separate badge with its own Phosphor icon and the word: On track (outlined green, check-circle), At risk (filled orange, warning), Overdue (filled red, warning-octagon, the word "Overdue"), Planning (outlined blue, compass). Never rely on colour alone. Filled badges are reserved for problems.
- Overdue and at-risk rows also get a 3px left edge in the matching colour.

## Whiteboards
- List page: a ruled table of boards (name, program, owner, last edited, who is in it, access) with "New whiteboard" as the one primary. Boards can be pinned to the dashboard.
- Board page: a live canvas with sticky notes, shapes, text, connectors, drawing and a toolbar. Show each editor's cursor and name label in their own colour, with a presence list at the top.
- Access: view or edit, following the role hierarchy (admin, member, viewer). Viewers cannot edit.
- Join by code or link, like Zoom. A board can be scheduled as an event, which appears on the calendar.
- Realtime via Supabase Realtime (broadcast for cursors, persisted rows for objects). Tables need organization_id and RLS in the same migration, plus pgTAP tests.

## Chat
- A "Chat" sidebar item with an unread count. Opening it shows a full-screen workspace: a thin icon rail on the far left, then a chat sidebar, then the conversation, then a members panel.
- Chat sidebar sections: Everyone (general), Teams, Programs (one per program), Direct messages. Each has unread count pills and presence dots: filled green means online, hollow ring means offline. People see only chats they belong to, apart from admins, who see all teams.
- Conversation: header with name and member count, date dividers, a "new messages" divider, file attachments (reuse the private documents bucket and signed URLs), and a composer with attach, emoji and mention. "Send message" is the single filled button. Viewers can read but not post.
- The chat tabs along the top work like the page tabs: open conversations are tabs that can be switched and closed.
- Replace the existing slide-out chat box on the right.

## Out of scope
Anything about Finance, billing, plans, bookkeeping or the app Hub. No placeholders, TODOs or lorem ipsum. Use real data from the database.

## Done means
Light and dark mode both work on every page. Run npx supabase test db, npm run typecheck, npm run lint, npm run check:labels, npm test, npm run build and npm run test:e2e. If one can't run, say which and why. Commit after each milestone: tokens and fonts, icons, shell and tabs, page restyles, whiteboards, chat.
