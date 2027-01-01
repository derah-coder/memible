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
- Rules live in plain functions with tests: `src/lib/schedule.ts` (when a verse comes back), `src/lib/plan.ts` (today's cards, bundles, old verses, days away), `src/lib/practice.ts` (the steps of one practice), `src/lib/match.ts` (comparing what was heard with the verse), `src/lib/reference.ts` (the same for "Matthew 5:3"). Change a rule there, never in a screen.
- One sitting: a verse is never said just once. It stays in front for a few goes in a row, then comes back once after all the others. `src/lib/exercises.ts` has the kinds of exercise and which words each one covers. `src/lib/goes.ts` has the list for a day: which kinds, in which order, with less help each time. How long that list is depends on the size someone chose on You (`Settings.size`: about 5, 12 or 18 goes) and on whether the verse is new, being learned or known. After a miss an easier go of the same words comes back. `src/lib/turns.ts` counts the goes and puts today's cards in order. `src/lib/sitting.ts` picks the next card and runs the "Keep going" rounds. Each day starts with a real try, and only that first one changes the return date; the rest is practice, so extra practice can never hurt. A card is saved the moment it is said (`finish` in `index.tsx`), not when the next one opens. A sitting keeps the day it started on until 3 in the morning.
- Verses in a row can be one card ("Matthew 7:7–10"). `Verse.ends` says after which word each of its verses ends, and `goes.ts` works through them: learn a verse, add the next, join them, then all of it. Cards joined by older versions have no `ends` and count as one part. `addPassage` and `makeOne` in `plan.ts` make one card out of single ones, and keep what was learned on those.
- Two screens for practice: `practice-screen.tsx` for saying or typing it, `tap-screen.tsx` for tapping words into place. What they share is in `practice-frame.tsx`. Everything random in an exercise comes from a seed, so a reload shows the same one, and wrong answers must never also be right.
- Telling someone they missed a word they said is the worst thing the app can do. Phones write "theirs is" as "there's", "this is" or "that is", so `match.ts` compares how words sound (`src/lib/sound.ts`), lets words run together, and tries every guess the phone sends (`listener.ts`). A single wrong word between right ones only has to sound half alike ("low" for "slow", `halfAlike`), one small word may be missing, and words people swap because they mean the same are named in `MIXED_UP`, so those are still noticed. When the last few words aren't the ones that come next, `lostAt` says how many were right before that, and the app stops listening and says so after a short quiet. The sun says "Get ready" until the microphone is really on (`Practice.hears`), because words said before that are lost. When changing any of this, measure both ways on recordings: readings without a mistake must pass, and the mistakes in `match.test.ts` must still be noticed.
- After a whole verse they also say where it is from: the book, the chapter and the verses. Those parts sit at the end of `Practice.words`, after `Practice.length` words of the verse, and the title is covered until they are said. `src/lib/reference.ts` listens for them. The numbers have to be right. A name the phone mangled counts, but another book's name doesn't. Someone who names the verse first is asked again at the end. Half a verse (a `Piece` without `hasVoice`) and the tapping screens don't ask for it.
- The bar at the bottom (`tab-bar.tsx`, places in `src/lib/tabs.ts`) shows on the four main screens: Today, My verses, Progress and You, with the big round Add in the exact middle. Add comes up out of the bar, so whatever is last on one of those screens needs `--bar-lift` of room below it. Each place has one job, so don't link to one from the top of another. How far someone has come goes on Progress (`progress-screen.tsx`, rules in `src/lib/reached.ts`), which only shows what was done: no streaks, and no words about days that were missed. Anything that can be set goes on You (`you-screen.tsx`). Someone with no verses yet gets the welcome screen instead.
- Adding verses is one screen with three ways in: ask AI, a book and chapter, or a bundle (`add-screen.tsx`). One job has one place, so don't make a second screen for finding verses. Bundles and the app's own lists by feeling are in `src/lib/picks.ts`. After changing them run `node scripts/keep-suggested.mjs`, which keeps their words for use without internet.
- Asking AI: `src/hooks/use-find.ts` runs the search, `src/lib/find.ts` has the instructions and the checks, and `src/lib/find.server.ts` asks through Lovable's gateway. The AI only says where to look, never what a verse says: the words come from the Bible in the app, and a place that doesn't exist, or whose words aren't the ones it meant, is left out. It can choose a few verses in a row, which are then one card (`isShortPassage` in `plan.ts` says how long that can be). Someone who may be in danger sees a person to call first. That is checked on the phone before anything is sent, again on the server, and by the AI. What someone writes is never saved or logged, and the screen says so, so use a model that keeps nothing (`data_retention` in the gateway's list of models) and keep "AI app context" off in Lovable. Without the AI, the app's own lists stand in. Never give the AI the words of a verse.
- Moving between screens: `stage.tsx` shows the new screen at once and lets a still copy of the old one (`src/lib/leaving.ts`) leave on top of it or below it. Never make the new screen wait for an animation: phones only turn on the microphone and the keyboard inside the tap. `moveBetween` says which way each screen goes, so add a new view there. Nothing moves for people who ask for less motion, or when the phone's own swipe already moved the screen.
- The strip above the page on iPhones takes the page's background color. `stage.tsx` sets it from the screen that shows, or from `--top-color` when the top of a screen has another color than the rest.
- Sounds: `src/lib/sounds.ts` makes them from plain notes. A miss always makes a soft one, never a harsh one, and each of the two kinds has its own switch on You. Never play one while the microphone is on.
- The Bible is in `public/bible/bsb/`, one file per book, loaded through `src/lib/bible.ts`. Never retype or reword a verse. `src/lib/verses.ts` only holds the demo verses, word for word from the same text.
- Never paste ESV or other copyrighted Bible text into code, tests or prompts. The ESV will come from its own service, through a server function, with the key in Secrets.
- Progress is saved on the device, only through `src/lib/progress.ts`. If its shape changes, old saved progress must still load.
- Backup: `src/lib/backup.ts` has the rules (joining two phones never loses anything learned), `src/lib/cloud.ts` is the only file that talks to the online copy, and `src/hooks/use-backup.ts` keeps it up to date. Everyone has one row in the `backups` table. The email holds a link that finishes it (`openLink`), often in another tab. When the link opens in another browser than the one that asked, that page shows 6 to 10 numbers to type there (`src/lib/link-code.ts`); how many is set on the server. The app on an iPhone's home screen always needs them (`isApart`), because links never open in it. The buttons stay hidden until that table and email-code sign-in exist, and while testing. It asks for an email by itself once a verse is done (`goOn` in `index.tsx`), and one more time on a later day. It can always be skipped, and never comes up in the middle of a verse or without internet.
- The totals: `src/lib/count.ts` decides what is sent, `src/hooks/use-count.ts` sends it to `/count` (`src/routes/count.ts`), and only numbers go: a random id, how many verses, and words said by day. Never add which verses, or anything that says who it is. It stays off while testing, in previews, for people whose browser asks not to be tracked, and for anyone who turned off "Count me in" on You, which also deletes what was counted. Two phones that share a backup share one id.
- The owner's page: `?view=impact`, reached from You. `src/lib/impact.ts` checks on the server that the signed-in email is the `OWNER_EMAIL` secret, and nobody else gets the row or the numbers. The tables and functions it needs are in `docs/impact.md`. `?demo=1&view=impact` shows it with made-up numbers.
- The voice: `src/lib/voice.ts` plays Barry Hays from `/voice/PSA.23.1`, and uses the phone's voice (`src/lib/phone-voice.ts`) when there is no internet. That address cuts the verse out of his chapter recording, from the first of two places that answers. They refuse a request without a user agent, and Cloudflare sends none by itself. `src/data/hays/` says where each verse is in bytes: two numbers a verse, start and size, and 0 when it isn't known. They were measured by listening to every chapter, so never edit them by hand. A computer voice must never read the ESV.
- One tap starts a card: "Say it", "Next card" and "Keep going" turn the microphone on themselves, inside the tap (see `begin` in `index.tsx`), once someone has said yes to listening. It turns off at Pause, at the end of the verse, and when the app is left (`src/lib/listener.ts`). Practice also works by typing, and by checking yourself.
- `public/sw.js` keeps the app working without internet. It only runs in the published app, not in the editor's preview.
- The daily reminder: `src/lib/reminder.ts` decides on which days there is one and what it says, `src/lib/push.ts` talks to the phone, and `src/hooks/use-reminder.ts` keeps it in step with the cards. It is quiet on a day someone practised and when nothing is due, comes weekly after a week away, and stops after two months. The message that wakes the phone is empty: what it says is left in the phone's own storage for `public/sw.js`, so no verse goes through a server. A phone that is woken must always show something, or it takes the permission away. `/reminders` keeps the times, `/api/public/remind` sends what is due, and a timer made with Lovable's managed HTTP scheduling calls that one (it only accepts addresses that start with `/api/public/`): see `docs/reminders.md`. Only send to the browsers' own addresses (`isAddress`). Google can refuse a new address for ten seconds, so never treat the first refusal as a failure.
- iPhones only allow reminders for the app on the home screen (`remindWay` says "home" in a browser), and only inside a tap. It is offered once at the end of a day, never in the same moment as the email, and stays on You. Everything about it stays hidden until the database part exists, while testing, and in previews.
- Colors are only in `src/colors.css`. No red. Dark blue means selected. Gold is the one main action.
- One main action and few words per screen. Plain words, no jargon.

## Testing by hand

- `?demo=1` opens with a set of verses, `?fresh=1` opens as a first visit, and `?days=3` pretends it is 3 days later. They can be combined, use a separate copy of the progress, and must never change the real one.
- Before pushing: `npx tsc --noEmit`, `npx eslint src`, `npx vitest run`.
