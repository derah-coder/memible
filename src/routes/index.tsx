import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useReducer, useState } from "react";
import { AllDoneScreen } from "@/components/all-done-screen";
import { HomeScreen } from "@/components/home-screen";
import { Splash } from "@/components/memible-art";
import { PracticeScreen } from "@/components/practice-screen";
import { loadProgress, saveProgress, type Progress } from "@/lib/progress";
import { dueVerses, levels, nextReview, suggestedLevel, type Level } from "@/lib/schedule";
import { dayKey, shiftDays } from "@/lib/verses";

type Search = { days?: number; view?: string; card?: string; level?: string };
export const Route = createFileRoute("/")({
  validateSearch: (raw: Record<string, unknown>): Search => ({
    ...(Number.isFinite(Number(raw["days"])) && raw["days"] !== undefined
      ? { days: Math.trunc(Number(raw["days"])) }
      : {}),
    ...(typeof raw["view"] === "string" ? { view: raw["view"] } : {}),
    ...(typeof raw["card"] === "string" ? { card: raw["card"] } : {}),
    ...(typeof raw["level"] === "string" ? { level: raw["level"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Memible — Today’s cards" },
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
const LONGEST_JUMP = 36500;

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const testing = search.days !== undefined;
  const [progress, setProgress] = useState<Progress | null>(null);
  const [splash, setSplash] = useState(true);
  const [checked, setChecked] = useState(false);
  const [missed, setMissed] = useState(false);
  const [session, setSession] = useState<{ ids: string[]; index: number } | null>(null);
  const [toast, setToast] = useState("");
  const [, checkDay] = useReducer((n: number) => n + 1, 0);
  const jump = Math.max(-LONGEST_JUMP, Math.min(LONGEST_JUMP, search.days ?? 0));
  const today = shiftDays(new Date(), jump);
  const todayKey = dayKey(today);

  useEffect(() => {
    const data = loadProgress(new Date(), testing);
    setProgress(data);
    saveProgress(data, testing);
  }, [testing]);
  useEffect(() => {
    if (!splash) return;
    const timer = setTimeout(() => setSplash(false), 2000);
    return () => clearTimeout(timer);
  }, [splash]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    // Phones keep the app open overnight, so look at the date again when it comes back.
    document.addEventListener("visibilitychange", checkDay);
    return () => document.removeEventListener("visibilitychange", checkDay);
  }, []);

  if (splash || !progress) {
    return (
      <main className="phone">
        <Splash onDone={() => setSplash(false)} />
      </main>
    );
  }

  const changeSearch = (patch: Search) =>
    navigate({ to: "/", search: (prev) => ({ ...prev, ...patch }), replace: true });
  const comingSoon = () => setToast("Coming soon");
  const uncheck = () => {
    setChecked(false);
    setMissed(false);
  };
  const due = dueVerses(progress.verses, today);
  const front = due.find((verse) => verse.id === search.card) ?? due[0];
  const level: Level =
    levels.find((name) => name === search.level) ?? suggestedLevel(front?.said ?? 0);

  const start = () => {
    if (!front) return;
    const others = due.filter((verse) => verse.id !== front.id);
    setSession({ ids: [front, ...others].map((verse) => verse.id), index: 0 });
    uncheck();
    changeSearch({ view: "practice", card: front.id, level });
  };

  const finishCard = () => {
    if (!front) return;
    const review = nextReview(front, missed, today);
    const count = front.text.split(" ").length;
    const updated: Progress = {
      ...progress,
      verses: progress.verses.map((verse) =>
        verse.id === front.id
          ? { ...verse, ...review, said: verse.said + 1, lastSaid: todayKey }
          : verse,
      ),
      wordsByDay: {
        ...progress.wordsByDay,
        [todayKey]: (progress.wordsByDay[todayKey] ?? 0) + count,
      },
    };
    setProgress(updated);
    if (!saveProgress(updated, testing)) setToast("Progress cannot be saved on this device");
    const remaining = dueVerses(updated.verses, today);
    const nextId = session?.ids[session.index + 1];
    const next = remaining.find((verse) => verse.id === nextId) ?? remaining[0];
    uncheck();
    if (next) {
      setSession(
        session
          ? { ...session, index: session.index + 1 }
          : { ids: remaining.map((verse) => verse.id), index: 0 },
      );
      changeSearch({ view: "practice", card: next.id, level: suggestedLevel(next.said) });
    } else {
      setSession(null);
      changeSearch({ view: "home", card: "", level: "" });
    }
  };

  const nav = (
    <div className="nav-actions">
      <button type="button" className="my-verses" onClick={comingSoon}>
        My verses
      </button>
      <button type="button" className="add" onClick={comingSoon} aria-label="Add a verse">
        <Plus size={24} strokeWidth={2.8} />
      </button>
    </div>
  );

  let screen;
  if (!front) {
    screen = <AllDoneScreen nav={nav} verses={progress.verses} today={today} />;
  } else if (search.view === "practice") {
    screen = (
      <PracticeScreen
        key={front.id}
        verse={front}
        today={today}
        level={level}
        checked={checked}
        missed={missed}
        position={(session?.index ?? 0) + 1}
        total={session?.ids.length ?? due.length}
        left={due.length - 1}
        onLevel={(next) => changeSearch({ level: next })}
        onShow={() => setChecked(true)}
        onMissed={() => setMissed(!missed)}
        onNext={finishCard}
        onClose={() => {
          uncheck();
          changeSearch({ view: "home" });
        }}
        onType={comingSoon}
      />
    );
  } else {
    screen = (
      <HomeScreen
        nav={nav}
        front={front}
        behind={due.filter((verse) => verse.id !== front.id).reverse()}
        verses={progress.verses}
        today={today}
        level={level}
        onLevel={(next) => changeSearch({ level: next })}
        onPick={(verse) => changeSearch({ card: verse.id, level: suggestedLevel(verse.said) })}
        onStart={start}
      />
    );
  }

  return (
    <main className="phone">
      {screen}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </main>
  );
}
