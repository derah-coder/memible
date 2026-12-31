import {
  BookOpen,
  ChevronRight,
  CircleHelp,
  Mic,
  Repeat,
  RotateCcw,
  Snail,
  Users,
  Volume1,
  Volume2,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { RisingSun } from "./memible-art";
import { PickRow, RowGroup, RowText, SwitchRow } from "./rows";
import { Sheet, TabTop } from "./ui-kit";
import { countVerses } from "@/lib/backup";
import { canListen } from "@/lib/listener";
import { wordsSaid, type Progress, type Settings } from "@/lib/plan";
import type { Way } from "@/lib/practice";
import { isByHeart } from "@/lib/schedule";
import { playSound, setSounds, soundsOn } from "@/lib/sounds";
import type { Size } from "@/lib/verses";
import { readsSlowly, setReadsSlowly } from "@/lib/voice";

/** About how often one verse is practised on a day. */
const SIZES: readonly (readonly [Size, string])[] = [
  ["quick", "A little"],
  ["full", "Normal"],
  ["deep", "A lot"],
];
const TIMES: Record<Size, number> = { quick: 5, full: 12, deep: 18 };
const WAYS: readonly (readonly [Way, string])[] = [
  ["say", "Out loud"],
  ["type", "Typing"],
  ["check", "Check myself"],
];

/** How far they have come, and what can be set. Every change is saved straight away. */
export function YouScreen(props: {
  progress: Progress;
  today: Date;
  /** How they go through a verse now, which may have changed on a card. */
  way: Way;
  onSettings: (settings: Settings) => void;
  onStartOver: () => void;
  /** To all of their verses. */
  onMine: () => void;
  /** The row about the daily reminder, once that is set up. */
  reminder: ReactNode;
  /** The row about the backup, once that is set up. */
  backup: ReactNode;
  isBackedUp: boolean;
  /** The row to the owner's page. Nothing for everyone else. */
  impact: ReactNode;
}) {
  const { progress, today, way, onSettings } = props;
  const heart = progress.verses.filter(isByHeart);
  const count = countVerses(progress);
  const { words } = wordsSaid(progress, today);
  const { size = "full" } = progress.settings ?? {};
  // A browser that can't listen isn't offered it.
  const ways = canListen() ? WAYS : WAYS.filter(([one]) => one !== "say");
  return (
    <div className="you-screen">
      <TabTop title="You" />
      <RisingSun />
      <div className="you-card">
        <button type="button" onClick={props.onMine}>
          <strong>{count}</strong>
          <span>
            {count === 1 ? "verse" : "verses"}
            <ChevronRight size={16} strokeWidth={3} aria-hidden="true" />
          </span>
        </button>
        <p>
          <strong>{countVerses({ ...progress, verses: heart })}</strong>
          <span>by heart</span>
        </p>
        <p>
          <strong>{words}</strong>
          <span>{words === 1 ? "word today" : "words today"}</span>
        </p>
      </div>

      {props.impact && <RowGroup label="Only you see this">{props.impact}</RowGroup>}
      <RowGroup label="Practice">
        <PickRow
          Icon={Repeat}
          title="How much"
          hint={`About ${TIMES[size]} times a verse`}
          value={size}
          options={SIZES}
          onChange={(next) => onSettings({ size: next })}
        />
        <PickRow
          Icon={Mic}
          title="How you answer"
          value={ways.some(([one]) => one === way) ? way : "check"}
          options={ways}
          onChange={(next) => onSettings({ way: next })}
        />
        {props.reminder}
      </RowGroup>

      <RowGroup label="Sounds">
        <SoundRow kind="right" />
        <SoundRow kind="miss" />
      </RowGroup>

      <RowGroup label="Bible">
        <div className="row">
          <RowText Icon={BookOpen} title="Berean Standard" hint="Read by Barry Hays" />
        </div>
        <SlowRow />
      </RowGroup>

      <RowGroup label="Your verses">
        {props.backup}
        <SwitchRow
          Icon={Users}
          title="Count me in"
          hint="Adds to Memible’s totals, never your verses"
          on={!progress.settings?.uncounted}
          onChange={(on) => onSettings({ uncounted: !on })}
        />
        <HelpRow />
        {count > 0 && (
          <StartOverRow count={count} isBackedUp={props.isBackedUp} onYes={props.onStartOver} />
        )}
      </RowGroup>
    </div>
  );
}

/** Turning one on plays it, so it is clear what it is. */
function SoundRow({ kind }: { kind: "right" | "miss" }) {
  const [on, setOn] = useState(() => soundsOn(kind));
  return (
    <SwitchRow
      Icon={kind === "right" ? Volume2 : Volume1}
      title={kind === "right" ? "When you get it right" : "When you miss"}
      on={on}
      onChange={(next) => {
        setSounds(next, kind);
        setOn(next);
        if (next) playSound(kind === "right" ? "right" : "slip");
      }}
    />
  );
}

function SlowRow() {
  const [on, setOn] = useState(readsSlowly);
  return (
    <SwitchRow
      Icon={Snail}
      title="Read to me slowly"
      on={on}
      onChange={(next) => {
        setReadsSlowly(next);
        setOn(next);
      }}
    />
  );
}

function StartOverRow(props: { count: number; isBackedUp: boolean; onYes: () => void }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const verses = props.count === 1 ? "your verse" : `all ${props.count} verses`;
  return (
    <>
      <button type="button" className="row" onClick={() => setOpen(true)}>
        <RowText Icon={RotateCcw} title="Start over" />
        <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
      </button>
      {open && (
        <Sheet label="Start over" onClose={close}>
          <h2 className="ask-title">Start over?</h2>
          <p className="sheet-line">
            This removes {verses} and everything you’ve learned
            {props.isBackedUp ? ", here and in your backup" : ""}.
          </p>
          <button type="button" className="gold-button" onClick={close}>
            Keep my verses
          </button>
          <button type="button" className="quiet-link" onClick={props.onYes}>
            Start over
          </button>
        </Sheet>
      )}
    </>
  );
}

/** When a verse comes back, each time it was known. */
const LADDER = ["1 day", "3 days", "1 week", "3 weeks", "2 months", "6 months", "1 year"];

function HelpRow() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="row" onClick={() => setOpen(true)}>
        <RowText Icon={CircleHelp} title="How Memible works" />
        <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
      </button>
      {open && (
        <Sheet label="How Memible works" onClose={close}>
          <h2 className="ask-title">Verses come back</h2>
          <p className="sheet-line">Each time you know one, it stays away longer.</p>
          <ol className="ladder">
            {LADDER.map((wait) => (
              <li key={wait}>{wait}</li>
            ))}
          </ol>
          <p className="sheet-line">Miss it, and you see it sooner.</p>
          <button type="button" className="gold-button" onClick={close}>
            Got it
          </button>
        </Sheet>
      )}
    </>
  );
}
