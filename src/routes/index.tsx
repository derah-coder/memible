import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AddScreen, type Picked } from "@/components/add-screen";
import { AllDoneScreen, BundleDoneScreen } from "@/components/all-done-screen";
import { AskScreen, IdeaScreen } from "@/components/ask-screen";
import { BackupPill, KeepScreen, RestoreScreen } from "@/components/backup-screens";
import { BundlePreview, BundleProgress } from "@/components/bundle-screen";
import { HomeScreen } from "@/components/home-screen";
import { Splash } from "@/components/memible-art";
import { MyVersesScreen } from "@/components/my-verses-screen";
import { PracticeScreen } from "@/components/practice-screen";
import { TapScreen } from "@/components/tap-screen";
import { Toast, type Notice } from "@/components/toast";
import { FirstVerseScreen, OldVersesScreen, WelcomeScreen } from "@/components/welcome-screens";
import { useBackup } from "@/hooks/use-backup";
import { useProgress } from "@/hooks/use-progress";
import { shouldAsk } from "@/lib/backup";
import type { BibleVerse } from "@/lib/bible";
import { dayKey } from "@/lib/days";
import { isTapped, levelOf, seedOf, type Exercise } from "@/lib/exercises";
import { canListen } from "@/lib/listener";
import {
  addVerses,
  bundleOf,
  exerciseFor,
  leaveForTomorrow,
  removeVerse,
  startDay,
  todaysCards,
  type Progress,
} from "@/lib/plan";
import type { Way } from "@/lib/practice";
import type { Testing } from "@/lib/progress";
import { levels, type Level } from "@/lib/schedule";
import {
  cardsLeft,
  finishCard,
  isOver,
  outcomeOf,
  startMore,
  startSitting,
  undoCard,
  type After,
  type Sitting,
} from "@/lib/sitting";
import { playSound, wakeSounds } from "@/lib/sounds";
import { turnsOn } from "@/lib/turns";
import type { Verse } from "@/lib/verses";

const views = [
  "home",
  "practice",
  "joined",
  "add",
  "ask",
  "idea",
  "bundle",
  "mine",
  "first",
  "old",
  "find",
  "backup",
  "restore",
] as const;
type View = (typeof views)[number];

type Search = {
  view?: View;
  /** The verse the screen is about. */
  card?: string;
  level?: Level;
  /** A ready-made bundle, before it is added. */
  bundle?: string;
  topic?: string;
  /** For testing: see lib/progress.ts. */
  days?: number;
  demo?: 1;
  fresh?: 1;
};

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const isOn = (value: unknown) => value === 1 || value === "1" || value === true;

function readSearch(raw: Record<string, unknown>): Search {
  const search: Search = {};
  const view = views.find((name) => name === raw["view"]);
  const level = levels.find((name) => name === raw["level"]);
  const card = text(raw["card"]);
  const bundle = text(raw["bundle"]);
  const topic = text(raw["topic"]);
  const days = raw["days"] === undefined || raw["days"] === "" ? NaN : Number(raw["days"]);
  if (view) search.view = view;
  if (card) search.card = card;
  if (level) search.level = level;
  if (bundle) search.bundle = bundle;
  if (topic) search.topic = topic;
  if (Number.isFinite(days)) search.days = Math.trunc(days);
  if (isOn(raw["demo"])) search.demo = 1;
  if (isOn(raw["fresh"])) search.fresh = 1;
  return search;
}

export const Route = createFileRoute("/")({
  validateSearch: readSearch,
  head: () => ({
    meta: [
      { title: "Memible" },
      {
        name: "description",
        content:
          "Memorize Bible verses a little at a time. Say today’s cards, with just the help you need.",
      },
      { property: "og:title", content: "Memible — Verses that come back to you" },
      { property: "og:description", content: "A gentle, daily way to remember Bible verses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** The card brought to the front today, and the help picked for it. */
type Choice = { day: string; id: string; level?: Level };

/** The card being said. */
type Card = {
  sitting: Sitting;
  /** Their first verses, so there is no home to go back to yet. */
  added: boolean;
  /** How it went. The screen keeps showing `before`, so nothing moves under their thumb. */
  done?: { before: Progress; after: After };
};

/** Keeps what it was given at first: a card doesn't turn into another exercise while it is open. */
function Held({ how, children }: { how: Exercise; children: (how: Exercise) => ReactNode }) {
  const [held] = useState(how);
  return children(held);
}

/** A card that isn't there any more: shows nothing for a moment, then goes home. */
function Gone({ onGone }: { onGone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onGone, 300);
    return () => clearTimeout(timer);
  });
  return null;
}

/** Decides which screen shows, and saves what happens on it. */
function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { history } = useRouter();
  const testing: Testing = search.demo
    ? "demo"
    : search.fresh
      ? "fresh"
      : search.days !== undefined
        ? "copy"
        : undefined;
  const { progress, today, save } = useProgress(testing, search.days ?? 0);
  const [splash, setSplash] = useState(true);
  const [card, setCard] = useState<Card | null>(null);
  /** Shows the card at once, inside the tap, while the address catches up. */
  const [opening, setOpening] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [way, setWay] = useState<Way>("say");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [old, setOld] = useState<{ found: BibleVerse[]; picks: string[] }>({
    found: [],
    picks: [],
  });

  const backup = useBackup(
    progress,
    (next) => {
      const opened = startDay(next, today);
      setNotice(null); // Its Undo would bring back an older copy.
      save(opened);
      return opened;
    },
    testing === undefined,
    (from) => {
      if (from) void navigate({ to: "/", search: { view: from }, replace: true });
      else setNotice({ text: "That link didn’t work" });
    },
  );

  useEffect(() => {
    if (!splash) return;
    const timer = setTimeout(() => setSplash(false), 2000);
    return () => clearTimeout(timer);
  }, [splash]);
  const view = opening ? "practice" : search.view;
  useEffect(() => {
    if (opening && search.view === "practice") setOpening(false);
    // Only once the address has changed, so the finished card stays until the next screen.
    if (!opening && search.view !== "practice" && search.view !== "joined") setCard(null);
  }, [opening, search.view]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, splash]);

  if (splash || !progress) {
    return (
      <main className="phone">
        <Splash onDone={() => setSplash(false)} />
      </main>
    );
  }

  /* Moving between screens */

  type Place = Omit<Search, "days" | "demo" | "fresh">;
  const move = (place: Place, replace: boolean) => {
    const { days, demo, fresh } = search;
    void navigate({
      to: "/",
      search: {
        ...place,
        ...(days !== undefined ? { days } : {}),
        ...(demo ? { demo } : {}),
        ...(fresh ? { fresh } : {}),
      },
      replace,
    });
  };
  const open = (place: Place) => {
    setNotice(null); // Whatever it said belongs to the screen before.
    move(place, false);
  };
  const swap = (place: Place) => move(place, true);
  const back = () => (history.canGoBack() ? history.back() : swap({}));

  /* Saving */

  const keep = (next: Progress, told?: Notice) => {
    const saved = save(next);
    backup.changed(next);
    setNotice(saved ? (told ?? null) : { text: "Progress can’t be saved on this device" });
  };
  const keepWithUndo = (next: Progress, line: string) => {
    keep(next, {
      text: line,
      undo: () => keep(progress),
    });
  };

  const isNew = progress.verses.length === 0;
  const cards = todaysCards(progress, today);
  const chosen = choice?.day === dayKey(today) ? choice : undefined;
  const front = cards.find((verse) => verse.id === chosen?.id) ?? cards[0];
  const named = progress.verses.find((verse) => verse.id === search.card);
  const choose = (id: string, level?: Level) =>
    setChoice({ day: dayKey(today), id, ...(level ? { level } : {}) });

  /* Saying cards */

  /** Has to run inside a tap: phones only turn the microphone on, or open the keyboard, then. */
  const begin = (next: Sitting, replace = false, added?: Progress) => {
    wakeSounds();
    flushSync(() => {
      setNotice(null);
      if (added) keep(added);
      setCard({ sitting: next, added: replace && (added !== undefined || card?.added === true) });
      setOpening(true);
    });
    const { id, level } = next;
    move({ view: "practice", card: id, ...(level ? { level } : {}) }, replace);
  };
  /** Back to where it was started from. The first verses go home, not back to adding. */
  const leave = () => (card?.added ? swap({}) : back());
  /** Saves how a card went as soon as it was said, so it counts even if they stop there. */
  const finish = (sitting: Sitting, missed: boolean, level: Level, aloud = true) => {
    const done = card?.done;
    const before = done
      ? undoCard(progress, done.before, done.after.progress, sitting.id)
      : progress;
    if (!before) return;
    const after = finishCard(before, sitting, missed, level, aloud);
    if (!done && !missed) playSound(after.next?.id === sitting.id ? "right" : "verse");
    setCard({ sitting, added: card?.added === true, done: { before, after } });
    setChoice(null);
    keep(after.progress, notice ?? undefined);
    // Asks the browser not to clear the verses when it is short of space.
    void navigator.storage?.persist?.().catch(() => undefined);
  };
  /** The next card, or back once the sitting is over. */
  const goOn = () => {
    const { joined, next } = card?.done?.after ?? {};
    if (joined && view !== "joined") {
      swap({ view: "joined", card: joined.id });
      return;
    }
    if (next && !isOver(next, today)) {
      begin(next, true);
      return;
    }
    if (card?.sitting.kind !== "one") playSound("day");
    if (!backup.isReady || !shouldAsk(backup, progress)) {
      leave();
      return;
    }
    backup.change({ asked: true });
    swap({ view: "backup" });
  };
  const more = startMore(progress, today);

  /* Adding and removing */

  const add = ({ verses, name, mixed }: Picked, isOld = false) => {
    const added = addVerses(progress, verses, today, { name, mixed, old: isOld });
    if (added.count === 0) {
      setNotice({
        text: verses.length === 1 ? "You already have this verse" : "You already have these",
      });
      return;
    }
    setOld({ found: [], picks: [] });
    // Someone with no cards yet starts right away.
    if (isNew && added.firstId) {
      const first = startSitting("today", added.firstId, added.progress, today);
      begin(first, true, added.progress);
      return;
    }
    const line =
      added.count === 1
        ? `${verses.find(({ id }) => id === added.firstId)?.reference ?? "Verse"} added`
        : `${added.count} verses added`;
    keepWithUndo(added.progress, line);
    swap({});
  };
  const remove = (verse: Verse) =>
    keepWithUndo(removeVerse(progress, verse.id), `${verse.reference} removed`);

  const verb = isNew ? "Start" : "Add";
  const nav = (
    <div className="nav-actions">
      <button type="button" className="my-verses" onClick={() => open({ view: "mine" })}>
        My verses
      </button>
      <button
        type="button"
        className="add"
        onClick={() => open({ view: "add" })}
        aria-label="Add verses"
      >
        <Plus size={24} strokeWidth={2.8} />
      </button>
    </div>
  );

  const home = () => {
    if (isNew) {
      return (
        <WelcomeScreen
          onFirst={() => open({ view: "first" })}
          onOld={() => open({ view: "old" })}
          onRestore={backup.isReady ? () => open({ view: "restore" }) : undefined}
        />
      );
    }
    if (!front) {
      return (
        <AllDoneScreen
          nav={nav}
          progress={progress}
          today={today}
          onStart={(verse) => begin(startSitting("today", verse.id, progress, today))}
          onMore={more && (() => begin(more))}
          onLeave={(verse) => keep(leaveForTomorrow(progress, verse.id))}
        />
      );
    }
    const others = cards.filter((verse) => verse.id !== front.id);
    const picked = chosen?.id === front.id ? chosen.level : undefined;
    const exercise = exerciseFor(progress, front, today);
    return (
      <HomeScreen
        nav={nav}
        progress={progress}
        front={front}
        others={others}
        today={today}
        level={picked ?? levelOf[exercise]}
        isTapped={!picked && isTapped(exercise)}
        onLevel={(level) => choose(front.id, level)}
        onPick={(verse) => choose(verse.id)}
        onStart={() => begin(startSitting("today", front.id, progress, today, picked))}
        onBundle={(verse) => open({ view: "bundle", card: verse.id })}
      />
    );
  };

  const screen = () => {
    switch (view) {
      case "practice": {
        const shown = card?.done?.before ?? progress;
        const id = card?.sitting.id ?? search.card;
        const verse = shown.verses.find((one) => one.id === id);
        if (!verse) return isNew ? home() : <Gone onGone={() => swap({})} />;
        // Opened again after a reload, it carries on with today's cards.
        let now = card?.sitting ?? startSitting("today", verse.id, shown, today, search.level);
        // Left open all night, it starts again as the first card of the new day.
        const isStale = !card?.done && isOver(now, today);
        if (isStale) now = { ...now, day: today };
        const exercise = exerciseFor(shown, verse, now.day);
        const saying = (how: Exercise) =>
          isTapped(how) ? (
            <TapScreen
              verse={verse}
              verses={shown.verses}
              exercise={how}
              seed={seedOf(`${verse.id} ${dayKey(now.day)} ${turnsOn(verse, now.day)?.done}`)}
              today={now.day}
              right={now.right}
              left={cardsLeft(shown, now)}
              outcome={(missed) => outcomeOf(shown, now, missed, levelOf[how])}
              onDone={(missed) => finish(now, missed, levelOf[how], false)}
              onNext={goOn}
              onClose={leave}
            />
          ) : (
            <PracticeScreen
              verse={verse}
              today={now.day}
              how={how}
              suggested={levelOf[exercise]}
              way={way === "say" && !canListen() ? "check" : way}
              listens={progress.listens === true}
              starts={card !== null && !isStale}
              right={now.right}
              left={cardsLeft(shown, now)}
              outcome={(missed, level) => outcomeOf(shown, now, missed, level)}
              onListens={() => keep({ ...progress, listens: true })}
              onWay={setWay}
              onNotice={(line) => setNotice({ text: line })}
              onDone={(missed, level) => finish(now, missed, level)}
              onNext={goOn}
              onClose={leave}
            />
          );
        return (
          <Held key={`${verse.id} ${now.turn} ${dayKey(now.day)}`} how={now.level ?? exercise}>
            {saying}
          </Held>
        );
      }

      case "joined":
        if (!named) return home();
        return (
          <BundleDoneScreen
            verse={named}
            today={today}
            last={!card?.done?.after.next}
            onNext={goOn}
          />
        );

      case "add":
      case "find":
        return (
          <AddScreen
            key={view}
            verb={view === "find" ? "Add" : verb}
            onlyVerses={view === "find"}
            onPick={(picked) => {
              if (view === "add") {
                add(picked);
                return;
              }
              const ids = picked.verses.map(({ id }) => id);
              setOld({
                found: [...picked.verses, ...old.found.filter(({ id }) => !ids.includes(id))],
                picks: [...new Set([...old.picks, ...ids])],
              });
              back();
            }}
            onBundle={(id) => open({ view: "bundle", bundle: id })}
            onAsk={() => open({ view: "ask" })}
            onClose={back}
          />
        );

      case "ask":
        return <AskScreen onTopic={(id) => open({ view: "idea", topic: id })} onClose={back} />;

      case "idea":
        return <IdeaScreen topicId={search.topic ?? ""} verb={verb} onPick={add} onClose={back} />;

      case "bundle":
        if (search.bundle) {
          return <BundlePreview bundleId={search.bundle} verb={verb} onAdd={add} onClose={back} />;
        }
        if (!named || !bundleOf(progress, named.id)) return home();
        return (
          <BundleProgress
            progress={progress}
            verse={named}
            today={today}
            onSay={(verse) => begin(startSitting("one", verse.id, progress, today))}
            onClose={back}
          />
        );

      case "mine":
        return (
          <MyVersesScreen
            progress={progress}
            today={today}
            corner={
              <BackupPill
                backup={backup}
                progress={progress}
                onStart={() => open({ view: "backup" })}
                onNotice={(line) => setNotice({ text: line })}
              />
            }
            onSay={(verse) => begin(startSitting("one", verse.id, progress, today))}
            onRemove={remove}
            onClose={back}
          />
        );

      case "first":
        if (!isNew) return home();
        return (
          <FirstVerseScreen
            onPick={(verse) => add({ verses: [verse], name: verse.reference, mixed: false })}
            onFind={() => open({ view: "add" })}
            onClose={back}
          />
        );

      case "old":
        return (
          <OldVersesScreen
            found={old.found}
            picks={old.picks}
            onPicks={(picks) => setOld({ ...old, picks })}
            onFind={() => open({ view: "find" })}
            onPick={(picked) => add(picked, true)}
            onClose={back}
          />
        );

      case "backup":
      case "restore": {
        if (!backup.isReady) return home();
        const Screen = view === "backup" ? KeepScreen : RestoreScreen;
        return <Screen backup={backup} progress={progress} today={today} onClose={back} />;
      }

      default:
        return home();
    }
  };

  return (
    <main className="phone">
      {screen()}
      {notice && <Toast notice={notice} onDone={() => setNotice(null)} />}
    </main>
  );
}
