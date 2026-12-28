import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { AddScreen, type Picked } from "@/components/add-screen";
import { AllDoneScreen, BundleDoneScreen } from "@/components/all-done-screen";
import { AskScreen, IdeaScreen } from "@/components/ask-screen";
import { BackupPill, KeepScreen, RestoreScreen } from "@/components/backup-screens";
import { BundlePreview, BundleProgress } from "@/components/bundle-screen";
import { HomeScreen } from "@/components/home-screen";
import { Splash } from "@/components/memible-art";
import { MyVersesScreen } from "@/components/my-verses-screen";
import { PracticeScreen } from "@/components/practice-screen";
import { Toast, type Notice } from "@/components/toast";
import { FirstVerseScreen, OldVersesScreen, WelcomeScreen } from "@/components/welcome-screens";
import { useBackup } from "@/hooks/use-backup";
import { useProgress } from "@/hooks/use-progress";
import { shouldAsk } from "@/lib/backup";
import type { BibleVerse } from "@/lib/bible";
import { dayKey } from "@/lib/days";
import { canListen } from "@/lib/listener";
import {
  addVerses,
  bundleOf,
  finishVerse,
  leaveForTomorrow,
  levelFor,
  removeVerse,
  reviewFor,
  startDay,
  todaysCards,
  type Progress,
} from "@/lib/plan";
import type { Way } from "@/lib/practice";
import type { Testing } from "@/lib/progress";
import { levels, type Level } from "@/lib/schedule";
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

/** The cards being said in one sitting. */
type Session = { ids: string[]; index: number };

/** The card brought to the front today, and the help picked for it. */
type Choice = { day: string; id: string; level?: Level };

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
  const [session, setSession] = useState<Session | null>(null);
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
  );

  useEffect(() => {
    if (!splash) return;
    const timer = setTimeout(() => setSplash(false), 2000);
    return () => clearTimeout(timer);
  }, [splash]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [search.view, splash]);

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

  const say = (ids: string[], level?: Level, replace = false) => {
    const first = ids[0];
    if (first === undefined) return;
    setNotice(null);
    setSession({ ids, index: 0 });
    move({ view: "practice", card: first, ...(level ? { level } : {}) }, replace);
  };
  /** The next card of this sitting, or back to where it was started from. */
  const sayNext = (after: Progress) => {
    const rest = session?.ids.slice(session.index + 1) ?? [];
    const next = rest.findIndex((id) => after.verses.some((verse) => verse.id === id));
    if (session && next >= 0) {
      setSession({ ...session, index: session.index + 1 + next });
      swap({ view: "practice", card: rest[next] ?? "" });
      return;
    }
    setSession(null);
    if (shouldAsk(backup, after)) {
      backup.change({ asked: true });
      swap({ view: "backup" });
      return;
    }
    back();
  };
  const finishCard = (verse: Verse, missed: boolean) => {
    const { progress: next, joined } = finishVerse(progress, verse.id, missed, today);
    keep(next);
    setChoice(null);
    // Asks the browser not to clear the verses when it is short of space.
    void navigator.storage?.persist?.().catch(() => undefined);
    if (joined) swap({ view: "joined", card: joined.id });
    else sayNext(next);
  };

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
      keep(added.progress);
      say([added.firstId], undefined, true);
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
          onStart={(verse) => say([verse.id])}
          onLeave={(verse) => keep(leaveForTomorrow(progress, verse.id))}
        />
      );
    }
    const others = cards.filter((verse) => verse.id !== front.id);
    const level =
      (chosen?.id === front.id ? chosen.level : undefined) ?? levelFor(progress, front, today);
    return (
      <HomeScreen
        nav={nav}
        progress={progress}
        front={front}
        others={others}
        today={today}
        level={level}
        onLevel={(picked) => choose(front.id, picked)}
        onPick={(verse) => choose(verse.id)}
        onStart={() =>
          say(
            [front, ...others].map(({ id }) => id),
            level,
          )
        }
        onBundle={(verse) => open({ view: "bundle", card: verse.id })}
      />
    );
  };

  const screen = () => {
    switch (search.view) {
      case "practice": {
        if (!named) return isNew ? home() : <Gone onGone={() => swap({})} />;
        const place = session?.ids.indexOf(named.id) ?? -1;
        const total = session && place >= 0 ? session.ids.length : 1;
        const index = Math.max(0, place);
        const suggested = levelFor(progress, named, today);
        return (
          <PracticeScreen
            key={named.id}
            verse={named}
            today={today}
            level={search.level ?? suggested}
            suggested={suggested}
            way={way === "say" && !canListen() ? "check" : way}
            listens={progress.listens === true}
            position={index + 1}
            total={total}
            left={total - index - 1}
            review={(missed) => reviewFor(progress, named, missed, today)}
            onListens={() => keep({ ...progress, listens: true })}
            onWay={setWay}
            onNotice={(line) => setNotice({ text: line })}
            onNext={(missed) => finishCard(named, missed)}
            onClose={back}
          />
        );
      }

      case "joined":
        if (!named) return home();
        return (
          <BundleDoneScreen
            verse={named}
            today={today}
            last={!session || session.index + 1 >= session.ids.length}
            onNext={() => sayNext(progress)}
          />
        );

      case "add":
      case "find":
        return (
          <AddScreen
            key={search.view}
            verb={search.view === "find" ? "Add" : verb}
            onlyVerses={search.view === "find"}
            onPick={(picked) => {
              if (search.view === "add") {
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
            onSay={(verse) => say([verse.id])}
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
            onSay={(verse) => say([verse.id])}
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
        const Screen = search.view === "backup" ? KeepScreen : RestoreScreen;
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
