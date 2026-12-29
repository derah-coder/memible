# Memible

Memible helps you memorize Bible verses, and brings old ones back just before you'd forget them. Say today's verses with as much help as you need, and each one returns after 1 day, 3 days, 1 week, and so on, up to once a year.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://memible.lovable.app

## What it does

- **Brings verses back.** Each verse returns after 1 day, 3 days, 1 week, 3 weeks, 2 months, 6 months, then once a year. Miss a word and it comes back sooner.
- **Never just once.** Go through each verse about 12 times, a different way each time, and once more at the end. Choose a little or a lot under You. Then keep going for as long as you like.
- **Mixes it up.** Say it with gaps, without the start or without the end, tap the missing words, tap each word's first letter, build it piece by piece, or name where it's from.
- **Several verses at once.** Pick Matthew 7:7–10 and learn it as one piece: a verse, then the next, then both together, until you say it all.
- **Sounds good.** Little chimes when you get it right, and a soft note when you miss. Turn either off under You.
- **Listens.** Say the verse and Memible checks each word, then lets you fix just the part you missed. You can also type it, hear it, or check yourself.
- **Reads to you.** Barry Hays reads any verse aloud, as slowly as you like.
- **Four levels of help.** Read, Gaps, Letters and Memory.
- **The whole Bible.** Pick any verses, or start a bundle that opens a new verse every three days.
- **Old verses too.** Add verses you learned years ago, and one comes back each day.
- **Works without internet** after the first visit.
- **Backs up.** Lose your phone, keep your verses. It takes an email and no password: tap the link you're sent, or type the numbers it shows.

The text is the [Berean Standard Bible](https://berean.bible), and the voice is [Barry Hays](https://openbible.com/audio/hays/) reading it. Both are in the public domain.

## Try it

| Add this to the address | What it does                       |
| ----------------------- | ---------------------------------- |
| `?demo=1`               | Opens with verses already in place |
| `?fresh=1`              | Opens as if it's your first visit  |
| `?days=3`               | Pretends it's 3 days later         |

These use a separate copy, so your own verses are never changed.

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ee5aa031-396a-42c1-9fec-67c34240ff61).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Run the checks with `npx tsc --noEmit`, `npx eslint src` and `npx vitest run`.
