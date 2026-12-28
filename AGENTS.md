<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Memible architecture

- TanStack Start, phone first, with a centered phone-width layout on laptops.
- `src/routes/index.tsx` only decides which screen shows and saves the result. Each screen has its own file in `src/components/`, and its styles in `src/styles/`.
- Rules live in plain functions with tests: `src/lib/schedule.ts` (when a verse comes back), `src/lib/plan.ts` (today's cards, bundles, old verses, days away), `src/lib/practice.ts` (the steps of one practice), `src/lib/match.ts` (comparing what was heard with the verse). Change a rule there, never in a screen.
- One sitting: a verse is never said just once. `src/lib/turns.ts` says how often it comes back that day (a new one 3 times right, a known one twice, each time with less help) and in which order. `src/lib/sitting.ts` picks the next card and runs the "Keep going" rounds. Only the first time each day changes the return date; the rest is practice, so extra practice can never hurt. A card is saved the moment it is said (`finish` in `index.tsx`), not when the next one opens. A sitting keeps the day it started on until 3 in the morning.
- The Bible is in `public/bible/bsb/`, one file per book, loaded through `src/lib/bible.ts`. Never retype or reword a verse. `src/lib/verses.ts` only holds the demo verses, word for word from the same text.
- Never paste ESV or other copyrighted Bible text into code, tests or prompts. The ESV will come from its own service, through a server function, with the key in Secrets.
- Progress is saved on the device, only through `src/lib/progress.ts`. If its shape changes, old saved progress must still load.
- Backup: `src/lib/backup.ts` has the rules (joining two phones never loses anything learned), `src/lib/cloud.ts` is the only file that talks to the online copy, and `src/hooks/use-backup.ts` keeps it up to date. Everyone has one row in the `backups` table. The buttons stay hidden until that table and email-code sign-in exist, and while testing.
- The voice: `src/lib/voice.ts` plays Barry Hays from `/voice/PSA.23.1`, and uses the phone's voice (`src/lib/phone-voice.ts`) when there is no internet. That address cuts the verse out of his chapter recording. `src/data/hays/` says where each verse is in bytes: two numbers a verse, start and size, and 0 when it isn't known. They were measured by listening to every chapter, so never edit them by hand. A computer voice must never read the ESV.
- One tap starts a card: "Say it", "Next card" and "Keep going" turn the microphone on themselves, inside the tap (see `begin` in `index.tsx`), once someone has said yes to listening. It turns off at Pause, at the end of the verse, and when the app is left (`src/lib/listener.ts`). Practice also works by typing, and by checking yourself.
- `public/sw.js` keeps the app working without internet. It only runs in the published app, not in the editor's preview.
- Colors are only in `src/colors.css`. No red. Dark blue means selected. Gold is the one main action.
- One main action and few words per screen. Plain words, no jargon.

## Testing by hand

- `?demo=1` opens with a set of verses, `?fresh=1` opens as a first visit, and `?days=3` pretends it is 3 days later. They can be combined, use a separate copy of the progress, and must never change the real one.
- Before pushing: `npx tsc --noEmit`, `npx eslint src`, `npx vitest run`.
