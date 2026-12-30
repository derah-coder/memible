import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AddScreen, type Picked } from "@/components/add-screen";
import { AllDoneScreen, BundleDoneScreen } from "@/components/all-done-screen";
import { AskScreen, IdeaScreen } from "@/components/ask-screen";
import { BackupRow, KeepScreen, NumbersScreen, RestoreScreen } from "@/components/backup-screens";
import { BundlePreview, BundleProgress } from "@/components/bundle-screen";
import { HomeScreen } from "@/components/home-screen";
import { Splash } from "@/components/memible-art";
import { ImpactRow, ImpactScreen } from "@/components/impact-screen";
import { MyVersesScreen } from "@/components/my-verses-screen";
import { PracticeScreen } from "@/components/practice-screen";
import { ReminderRow, RemindScreen } from "@/components/remind-screen";
import { Stage } from "@/components/stage";
import { TabBar, type Tab } from "@/components/tab-bar";
import { TapScreen } from "@/components/tap-screen";
import { Toast, type Notice } from "@/components/toast";
import { FirstVerseScreen, OldVersesScreen, WelcomeScreen } from "@/components/welcome-screens";
import { YouScreen } from "@/components/you-screen";
import { useBackup } from "@/hooks/use-backup";
import { useCount } from "@/hooks/use-count";
import { useImpact } from "@/hooks/use-impact";
import { useProgress } from "@/hooks/use-progress";
import { useReminder } from "@/hooks/use-reminder";
import { askedNow, shouldAsk } from "@/lib/backup";
import type { BibleVerse } from "@/lib/bible";
import { dayKey } from "@/lib/days";
import { isTapped, levelOf, seedOf } from "@/lib/exercises";
import { pieceOf, type Go } from "@/lib/goes";
import { canListen } from "@/lib/listener";
import {
  addVerses,
  bundleOf,
  goFor,
  leaveForTomorrow,
  makeOne,
  newProgress,
  removeVerse,
  startDay,
  todaysCards,
  type Progress,
} from "@/lib/plan";
import type { Way } from "@/lib/practice";
import type { Testing } from "@/lib/progress";
import { clockLabel } from "@/lib/reminder";
import { levels, type Level } from "@/lib/schedule";
import {
  barsOf,
  cardsLeft,
  finishCard,
  isOver,
  outcomeOf,
  startMore,
  startOne,
  startSitting,
  undoCard,
  type After,
  type Sitting,
} from "@/lib/sitting";
import { playSound, wakeSounds, type Sound } from "@/lib/sounds";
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
  "you",
  "first",
  "old",
  "find",
  "backup",
  "restore",
  "numbers",
  "impact",
  "remind",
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
function Held({ go, children }: { go: Go; children: (go: Go) => ReactNode }) {
  const [held] = useState(go);
  return children(held);
}

/** A card that isn't there any more: shows nothing for a moment, then goes home. */
function Gone({ onGone }: { onGone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onGone, 300);
    return () => clearTimeout(timer);
  });
  return <div />;
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Today is right behind this screen, so going back to it leaves nothing behind. */
    overToday?: boolean;
  }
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
  /** Chosen on a card, for as long as the app is open. The usual one is set on You. */
  const [chosenWay, setWay] = useState<Way | undefined>();
  const way = chosenWay ?? progress?.settings?.way ?? "say";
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
    (to) => {
      if (to) void navigate({ to: "/", search: { view: to }, replace: true });
      else setNotice({ text: "That link didn’t work" });
    },
  );

  useCount(progress, today, testing === undefined, (person) => {
    if (!progress) return;
    save({ ...progress, person });
    backup.changed({ ...progress, person });
  });
  const reminder = useReminder(progress, today, testing === undefined, () =>
    setNotice({ text: "Reminders didn’t work. Try again." }),
  );
  const isExample = search.demo === 1 && search.view === "impact";
  const isAsking = search.view === "you" || search.view === "impact";
  const impact = useImpact(backup.email, today, isAsking && testing === undefined, isExample);

  useEffect(() => {
    if (!splash) return;
    const timer = setTimeout(() => setSplash(false), 2000);
    return () => clearTimeout(timer);
  }, [splash]);
  const view = opening ? "practice" : (search.view ?? "home");
  useEffect(() => {
    if (opening && search.view === "practice") setOpening(false);
    // Only once the address has changed, so the finished card stays until the next screen.
    // The screens that ask for an email or a time go on with the next card.
    const { view = "home" } = search;
    if (!opening && !["practice", "joined", "backup", "remind"].includes(view)) setCard(null);
  }, [opening, search]);
  if (splash || !progress) {
    return (
      <main className="phone">
        <Stage view="splash">
          <Splash onDone={() => setSplash(false)} />
        </Stage>
        <TabBar tab={undefined} onTab={() => undefined} onAdd={() => undefined} />
      </main>
    );
  }

  /* Moving between screens */

  type Place = Omit<Search, "days" | "demo" | "fresh">;
  const move = (place: Place, replace: boolean, overToday = false) => {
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
      state: { overToday },
    });
  };
  const open = (place: Place) => {
    setNotice(null); // Whatever it said belongs to the screen before.
    move(place, false);
  };
  const swap = (place: Place) => move(place, true);
  const back = () => (history.canGoBack() ? history.back() : swap({}));
  /** The bar at the bottom. However often they switch, going back leads to Today. */
  const goTo = (tab: Tab) => {
    if (tab === view) return;
    setNotice(null);
    const isOver = history.location.state.overToday === true;
    if (view === "home") move({ view: tab }, false, true);
    else if (tab !== "home") move({ view: tab }, true, isOver);
    else if (isOver) back();
    else swap({});
  };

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
  const finish = (
    sitting: Sitting,
    missed: boolean,
    level: Level,
    /** Said, not tapped. */
    aloud: boolean,
    sound: Sound,
  ) => {
    const done = card?.done;
    const before = done
      ? undoCard(progress, done.before, done.after.progress, sitting.id)
      : progress;
    if (!before) return;
    const after = finishCard(before, sitting, missed, level, aloud);
    const isOnward = !missed && !done && after.next?.id !== sitting.id;
    playSound(sound === "right" && isOnward ? "verse" : sound);
    setCard({ sitting, added: card?.added === true, done: { before, after } });
    setChoice(null);
    keep(after.progress, notice ?? undefined);
    // Asks the browser not to clear the verses when it is short of space.
    void navigator.storage?.persist?.().catch(() => undefined);
  };
  const following = card?.done?.after.next;
  const next = following && !isOver(following, today) ? following : undefined;
  /** The next card, or back once the sitting is over. */
  const goOn = () => {
    const { id, kind, isSolo } = card?.sitting ?? {};
    const joined = card?.done?.after.joined;
    if (joined && view === "practice") {
      swap({ view: "joined", card: joined.id });
      return;
    }
    if (view !== "backup" && view !== "remind") {
      const isDayDone = !next && kind !== "one" && !isSolo;
      if (isDayDone) playSound("day");
      // Only between two verses or at the end, never while they are in the middle of one.
      const canAsk = next?.id !== id && navigator.onLine && backup.isReady;
      const asksEmail = canAsk && shouldAsk(backup, today);
      // One question at a time. The first email comes first, or a phone could lose it all.
      const isFirst = asksEmail && !backup.asks && !backup.asked;
      if (isDayDone && !isFirst && navigator.onLine && reminder.shouldAsk) {
        reminder.asked();
        swap({ view: "remind" });
        return;
      }
      if (asksEmail) {
        backup.change(askedNow(backup, today));
        swap({ view: "backup" });
        return;
      }
    }
    if (next) begin(next, true);
    else leave();
  };
  const more = startMore(progress, today);

  /* Adding and removing */

  const add = ({ verses, name, mixed, together }: Picked, isOld = false) => {
    const added = addVerses(progress, verses, today, {
      name,
      mixed,
      old: isOld,
      ...(together === undefined ? {} : { together }),
    });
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
    const first = added.progress.verses.find(({ id }) => id === added.firstId);
    const line =
      added.count === 1 || together
        ? `${first?.reference ?? "Verse"} added`
        : `${added.count} verses added`;
    keepWithUndo(added.progress, line);
    swap({});
  };
  const remove = (verse: Verse) =>
    keepWithUndo(removeVerse(progress, verse.id), `${verse.reference} removed`);

  /** Everything goes but what they set. */
  const startOver = () => {
    const { settings, listens, person } = progress;
    const blank = newProgress();
    const next = {
      ...blank,
      ...(settings ? { settings } : {}),
      ...(listens ? { listens } : {}),
      ...(person ? { person } : {}),
      ...(backup.email ? { startedOver: Date.now() } : {}),
    };
    keepWithUndo(next, "Your verses are gone");
    swap({});
  };

  const verb = isNew ? "Start" : "Add";
  const home = () => {
    if (isNew) {
      return (
        <WelcomeScreen
          key="welcome"
          onFirst={() => open({ view: "first" })}
          onOld={() => open({ view: "old" })}
          onRestore={backup.isReady ? () => open({ view: "restore" }) : undefined}
        />
      );
    }
    if (!front) {
      return (
        <AllDoneScreen
          key="done"
          progress={progress}
          today={today}
          onStart={(verse) => begin(startSitting("today", verse.id, progress, today))}
          onMore={more && (() => begin(more))}
          onLeave={(verse) => keep(leaveForTomorrow(progress, verse.id))}
          reminder={reminder.isOn ? clockLabel(reminder.time) : undefined}
          onRemind={
            reminder.isReady && reminder.way === "can" && !reminder.isOn && !reminder.isRefused
              ? () => open({ view: "remind" })
              : undefined
          }
        />
      );
    }
    const others = cards.filter((verse) => verse.id !== front.id);
    const picked = chosen?.id === front.id ? chosen.level : undefined;
    const { how } = goFor(progress, front, today);
    return (
      <HomeScreen
        key={front.id}
        progress={progress}
        front={front}
        others={others}
        today={today}
        level={picked ?? levelOf[how]}
        isTapped={!picked && isTapped(how)}
        onLevel={(level) => choose(front.id, level)}
        onPick={(verse) => choose(verse.id)}
        onStart={() => begin(startSitting("today", front.id, progress, today, picked))}
        onBundle={(verse) => open({ view: "bundle", card: verse.id })}
      />
    );
  };

  /** Addresses that no longer lead anywhere show Today. */
  const isGone =
    (view === "joined" && !named) ||
    (view === "bundle" && !search.bundle && !(named && bundleOf(progress, named.id))) ||
    (view === "first" && !isNew) ||
    ((view === "backup" || view === "restore") && !backup.isReady) ||
    (view === "numbers" && !backup.numbers) ||
    (view === "remind" && !(reminder.isReady && ["can", "blocked"].includes(reminder.way))) ||
    (view === "impact" && (impact === "notYours" || (!backup.email && !isExample))) ||
    (view === "practice" && isNew);
  const shown: View = isGone ? "home" : view;

  const screen = (): ReactElement => {
    switch (shown) {
      case "practice": {
        const then = card?.done?.before ?? progress;
        const id = card?.sitting.id ?? search.card;
        const verse = then.verses.find((one) => one.id === id);
        if (!verse) return <Gone onGone={() => swap({})} />;
        // Opened again after a reload, it carries on with today's cards.
        let now = card?.sitting ?? startSitting("today", verse.id, then, today, search.level);
        // Left open all night, it starts again as the first card of the new day.
        const isStale = !card?.done && isOver(now, today);
        if (isStale) now = { ...now, day: today };
        const go = goFor(then, verse, now.day);
        const saying = ({ how, ...part }: Go) =>
          isTapped(how) ? (
            <TapScreen
              verse={pieceOf(verse, part)}
              verses={then.verses}
              exercise={how}
              seed={seedOf(`${verse.id} ${dayKey(now.day)} ${turnsOn(verse, now.day)?.done}`)}
              today={now.day}
              bars={barsOf(then, now)}
              left={cardsLeft(then, now)}
              outcome={(missed) => outcomeOf(then, now, missed, levelOf[how])}
              onDone={(missed) =>
                finish(now, missed, levelOf[how], false, missed ? "tap" : "right")
              }
              onNext={goOn}
              onClose={leave}
            />
          ) : (
            <PracticeScreen
              verse={pieceOf(verse, part)}
              known={part.known}
              today={now.day}
              how={how}
              suggested={levelOf[go.how]}
              way={way === "say" && !canListen() ? "check" : way}
              listens={progress.listens === true}
              starts={card !== null && !isStale}
              bars={barsOf(then, now)}
              left={cardsLeft(then, now)}
              outcome={(missed, level) => outcomeOf(then, now, missed, level)}
              onListens={() => keep({ ...progress, listens: true })}
              onWay={setWay}
              onNotice={(line) => setNotice({ text: line })}
              onDone={(missed, level, slipped) =>
                finish(now, missed, level, true, slipped ? "slip" : "right")
              }
              onNext={goOn}
              onClose={leave}
            />
          );
        return (
          <Held
            key={`${verse.id} ${now.turn} ${dayKey(now.day)}`}
            go={now.level ? { ...go, how: now.level } : go}
          >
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
            progress={progress}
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
        return (
          <AskScreen
            onTopic={(id) => open({ view: "idea", topic: id })}
            onClose={isNew ? back : undefined}
          />
        );

      case "idea":
        return <IdeaScreen topicId={search.topic ?? ""} verb={verb} onPick={add} onClose={back} />;

      case "bundle":
        if (search.bundle) {
          return (
            <BundlePreview
              progress={progress}
              bundleId={search.bundle}
              verb={verb}
              onAdd={add}
              onClose={back}
            />
          );
        }
        if (!named) return home();
        return (
          <BundleProgress
            progress={progress}
            verse={named}
            today={today}
            onSay={(verse) => begin(startOne(progress, verse.id, today))}
            onTogether={(bundle) => {
              const one = makeOne(progress, bundle, today);
              if (one.count === 0) return;
              keepWithUndo(one.progress, `${bundle.name} is one card now`);
              swap({});
            }}
            onClose={back}
          />
        );

      case "mine":
        return (
          <MyVersesScreen
            progress={progress}
            today={today}
            onSay={(verse) => begin(startOne(progress, verse.id, today))}
            onRemove={remove}
          />
        );

      case "you":
        return (
          <YouScreen
            progress={progress}
            today={today}
            way={way}
            onSettings={(settings) => {
              if (settings.way) setWay(undefined);
              keep({ ...progress, settings: { ...progress.settings, ...settings } });
            }}
            onStartOver={startOver}
            isBackedUp={backup.email !== undefined}
            reminder={
              <ReminderRow
                reminder={reminder}
                onOpen={() => open({ view: "remind" })}
                onBackUp={
                  backup.isReady && !backup.email && !isNew
                    ? () => open({ view: "backup" })
                    : undefined
                }
              />
            }
            impact={
              impact &&
              impact !== "notYours" && (
                <ImpactRow impact={impact} onOpen={() => open({ view: "impact" })} />
              )
            }
            backup={
              <BackupRow
                backup={backup}
                progress={progress}
                onStart={() => open({ view: "backup" })}
                onNotice={(line) => setNotice({ text: line })}
              />
            }
          />
        );

      case "impact":
        return <ImpactScreen impact={impact} today={today} isExample={isExample} onClose={back} />;

      case "remind":
        return (
          <RemindScreen
            reminder={reminder}
            isAsked={card !== null}
            onDone={(line) => {
              if (card) goOn();
              else back();
              setNotice({ text: line });
            }}
            onClose={card ? goOn : back}
          />
        );

      case "first":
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
        return (
          <KeepScreen
            backup={backup}
            progress={progress}
            today={today}
            isAsked={card !== null}
            hasNext={next !== undefined}
            onClose={card ? goOn : back}
          />
        );

      case "numbers":
        return <NumbersScreen numbers={backup.numbers ?? ""} onClose={() => swap({})} />;

      case "restore":
        return <RestoreScreen backup={backup} progress={progress} today={today} onClose={back} />;

      default:
        return home();
    }
  };

  // Someone with no verses yet has the welcome screen instead of the bar.
  const tab =
    shown === "mine" || shown === "you" || (!isNew && (shown === "home" || shown === "ask"))
      ? shown
      : undefined;
  return (
    <main className={`phone ${tab ? "has-bar" : ""}`}>
      <Stage view={shown}>{screen()}</Stage>
      <TabBar tab={tab} onTab={goTo} onAdd={() => open({ view: "add" })} />
      {notice && <Toast notice={notice} onDone={() => setNotice(null)} />}
    </main>
  );
}
