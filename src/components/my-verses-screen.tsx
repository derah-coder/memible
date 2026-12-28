import { Minus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SmallSun, Speaker } from "./icons";
import { ScreenTop, Sheet } from "./ui-kit";
import { backLabel, capitalize, dateLabel, dayKey, monthLabel } from "@/lib/days";
import { bundleOf, nameIn, type Progress } from "@/lib/plan";
import { isByHeart, isWaiting } from "@/lib/schedule";
import type { Verse } from "@/lib/verses";
import { playSound, setSounds, soundsOn } from "@/lib/sounds";
import { getReady, readAloud } from "@/lib/voice";
import { wordsOf } from "@/lib/words";

type Props = {
  progress: Progress;
  today: Date;
  /** The backup button. */
  corner: ReactNode;
  onSay: (verse: Verse) => void;
  onRemove: (verse: Verse) => void;
  onClose: () => void;
};

export function MyVersesScreen(props: Props) {
  const { progress, today, onSay, onRemove, onClose } = props;
  const [removing, setRemoving] = useState(false);
  const [openId, setOpenId] = useState<string | undefined>();
  const { verses, queue } = progress;
  const todayKey = dayKey(today);
  const dayOf = (verse: Verse) => (verse.due < todayKey ? todayKey : verse.due);
  const byDay = (a: Verse, b: Verse) => dayOf(a).localeCompare(dayOf(b));
  const coming = verses.filter((verse) => !isWaiting(verse) && !isByHeart(verse)).sort(byDay);
  const waiting = queue.flatMap((id) => verses.find((verse) => verse.id === id) ?? []);
  const heart = verses.filter(isByHeart).sort(byDay);
  const due = coming.filter((verse) => verse.due <= todayKey).length;
  // A short list still runs from the lightest blue to the darkest.
  const stride = coming.length - due <= 3 ? 3 : coming.length - due <= 4 ? 2 : 1;
  const open = verses.find((verse) => verse.id === openId);

  const tap = (verse: Verse) => (removing ? onRemove(verse) : setOpenId(verse.id));
  const row = (verse: Verse, side: string, tone: string, mark?: "today" | "heart") => (
    <li key={verse.id}>
      <button
        type="button"
        className={`my-row ${tone}`}
        aria-label={`${removing ? "Remove " : ""}${verse.reference}${side ? `, ${side}` : ""}`}
        onClick={() => tap(verse)}
      >
        {removing ? (
          <span className="minus" aria-hidden="true">
            <Minus size={16} strokeWidth={4} />
          </span>
        ) : (
          <>
            {mark === "today" && <span className="due-dot" aria-hidden="true" />}
            {mark === "heart" && <SmallSun />}
          </>
        )}
        <span className="my-reference">{verse.reference}</span>
        <span className="my-side">{side}</span>
      </button>
    </li>
  );

  return (
    <div className="my-screen">
      <ScreenTop
        title="My verses"
        closeLabel="Back to today’s cards"
        onClose={onClose}
        corner={props.corner}
        action={
          verses.length > 0 && (
            <button
              type="button"
              className="text-link"
              aria-pressed={removing}
              onClick={() => setRemoving(!removing)}
            >
              {removing ? "Done" : "Remove verses"}
            </button>
          )
        }
      />
      <div className="my-lists">
        {coming.length > 0 && (
          <section>
            <h2>Coming back</h2>
            <ul>
              {coming.map((verse, i) => {
                const isDue = verse.due <= todayKey;
                const side = verse.lastSaid
                  ? capitalize(dateLabel(dayOf(verse), today))
                  : isDue && !verse.old
                    ? "New"
                    : capitalize(dateLabel(dayOf(verse), today));
                return row(
                  verse,
                  side,
                  isDue ? "is-today" : `is-later-${Math.min(6, (i - due) * stride)}`,
                  isDue ? "today" : undefined,
                );
              })}
            </ul>
          </section>
        )}
        {waiting.length > 0 && (
          <section>
            <h2>Up next</h2>
            <ul>{waiting.map((verse, i) => row(verse, i === 0 ? "Next" : "", "is-waiting"))}</ul>
          </section>
        )}
        {heart.length > 0 && (
          <section>
            <h2>By heart</h2>
            <ul>
              {heart.map((verse, i) => {
                const side = verse.due <= todayKey ? "Today" : monthLabel(verse.due);
                return row(verse, side, `is-heart-${Math.min(3, i)}`, "heart");
              })}
            </ul>
          </section>
        )}
        {verses.length === 0 && <p className="no-verses">No verses yet.</p>}
        <SoundSwitch />
      </div>
      {open && (
        <VerseSheet
          key={open.id}
          verse={open}
          line={lineFor(progress, open, today)}
          onSay={() => onSay(open)}
          onRemove={() => {
            setOpenId(undefined);
            onRemove(open);
          }}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </div>
  );
}

/** The little sounds for getting something right. */
function SoundSwitch() {
  const [on, setOn] = useState(soundsOn);
  const change = () => {
    setSounds(!on);
    setOn(!on);
    if (!on) playSound("right");
  };
  return (
    <button type="button" className="sound-switch" role="switch" aria-checked={on} onClick={change}>
      Sounds
      <span aria-hidden="true">{on ? "On" : "Off"}</span>
    </button>
  );
}

/** "Said 4 times. Back on January 9". */
function lineFor(progress: Progress, verse: Verse, today: Date): string {
  if (isWaiting(verse)) {
    const bundle = bundleOf(progress, verse.id);
    const before = bundle?.verseIds[bundle.verseIds.indexOf(verse.id) - 1];
    return bundle && before ? `Opens after ${nameIn(bundle, before)}` : "Waiting its turn";
  }
  const day = dayKey(today);
  const back = verse.due <= day ? "Back today" : backLabel(verse.due, today);
  if (!verse.lastSaid) {
    if (verse.old) return `From before. ${back}`;
    return verse.due <= day ? "New today" : `New. ${back}`;
  }
  if (isByHeart(verse)) {
    return `Known by heart. ${verse.due <= day ? back : `Back in ${monthLabel(verse.due)}`}`;
  }
  if (verse.lastSaid === day && verse.said === 1) return `Said today. ${back}`;
  return `Said ${verse.said === 1 ? "once" : `${verse.said} times`}. ${back}`;
}

function VerseSheet(props: {
  verse: Verse;
  line: string;
  onSay: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const { verse, line } = props;
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    getReady(verse);
    return () => stop.current?.();
  }, [verse]);
  const hear = () => {
    if (playing) {
      stop.current?.();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    stop.current = readAloud(verse, wordsOf(verse.text), 0, false, {
      onWord: () => undefined,
      onEnd: () => setPlaying(false),
    });
  };
  const length = verse.reference.length;
  return (
    <Sheet label={verse.reference} onClose={props.onClose}>
      <h2 style={{ fontSize: `min(40px, ${(151 / length).toFixed(1)}vw, ${560 / length}px)` }}>
        {verse.reference}
      </h2>
      <p className="sheet-line">{line}</p>
      <p className={`sheet-verse ${verse.text.length > 130 ? "is-long" : ""}`}>{verse.text}</p>
      <button type="button" className="hear-pill" aria-pressed={playing} onClick={hear}>
        <span>
          <Speaker size={19} />
          {playing ? "Stop" : "Hear it"}
        </span>
      </button>
      <button type="button" className="gold-button" onClick={props.onSay}>
        Say it now
      </button>
      <button type="button" className="quiet-link" onClick={props.onRemove}>
        Remove this verse
      </button>
    </Sheet>
  );
}
