import { Bell, BellRing, ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { RowText } from "./rows";
import { Sheet } from "./ui-kit";
import type { ReminderControls } from "@/hooks/use-reminder";
import { isApart } from "@/lib/cloud";
import { clockLabel, moveTime, OFFERED, STEP } from "@/lib/reminder";

const RAYS = Array.from({ length: 16 }, (_, i) => i);

/** The sun stands where it would be at that time, from behind the cards up and down again. */
function DaySun({ minutes }: { minutes: number }) {
  const day = Math.max(0, Math.min(1, (minutes - 300) / 1050));
  const x = 28 + 294 * day;
  const y = 262 - 176 * Math.sin(Math.PI * day);
  return (
    <svg
      className="day-sun"
      viewBox="0 0 350 250"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <g style={{ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` }}>
        {RAYS.map((i) => (
          <rect
            key={i}
            className="ray-said"
            x="64"
            y="-4.5"
            width={i % 2 ? 13 : 20}
            height="9"
            rx="4.5"
            transform={`rotate(${i * 22.5})`}
          />
        ))}
        <circle className="sun-fill" r="52" />
      </g>
    </svg>
  );
}

/** Three times to choose from. The chosen one opens, so it can be moved a little. */
function TimeCards(props: {
  pick: number;
  times: number[];
  onPick: (pick: number) => void;
  onMove: (by: number) => void;
}) {
  const { pick, times, onMove } = props;
  return (
    <div className="time-cards" role="group" aria-label="Reminder time">
      {OFFERED.map(([name], i) => {
        const isOn = i === pick;
        const time = clockLabel(times[i] ?? 0);
        return (
          <div key={name} className={isOn ? "is-on" : ""}>
            <button
              type="button"
              className="time-name"
              aria-pressed={isOn}
              onClick={() => props.onPick(i)}
            >
              <span>{name}</span>
              {!isOn && <span className="time-side">{time}</span>}
            </button>
            {isOn && (
              <div className="time-moves">
                <button
                  type="button"
                  aria-label={`${STEP} minutes earlier`}
                  onClick={() => onMove(-STEP)}
                >
                  <Minus size={22} strokeWidth={3} />
                </button>
                <span aria-live="polite">{time}</span>
                <button
                  type="button"
                  aria-label={`${STEP} minutes later`}
                  onClick={() => onMove(STEP)}
                >
                  <Plus size={22} strokeWidth={3} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Choosing the time of the daily reminder. The phone asks for permission after the tap. */
export function RemindScreen(props: {
  reminder: ReminderControls;
  /** It came up by itself at the end of a day, so there is a clear way to say no. */
  isAsked: boolean;
  onDone: (told: string) => void;
  onClose: () => void;
}) {
  const { reminder, isAsked, onDone, onClose } = props;
  const [pick, setPick] = useState(reminder.pick);
  const [times, setTimes] = useState(reminder.times);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState("");
  const time = times[pick] ?? 0;

  const turnOn = async () => {
    setBusy(true);
    setTold("");
    try {
      if (await reminder.turnOn(pick, times)) onDone(`See you at ${clockLabel(time)}`);
      else if (Notification.permission === "denied")
        setTold("Notifications are blocked. Allow them in settings.");
    } catch {
      setTold(navigator.onLine ? "That didn’t work. Try again." : "No internet. Try again.");
    }
    setBusy(false);
  };
  return (
    <div className="remind">
      <div className="backup-bar">
        {!isAsked && (
          <button type="button" className="close" aria-label="Go back" onClick={onClose}>
            <ChevronLeft size={28} strokeWidth={2.6} />
          </button>
        )}
      </div>
      <h1>
        When should we
        <br />
        remind you?
      </h1>
      <DaySun minutes={time} />
      <TimeCards
        pick={pick}
        times={times}
        onPick={setPick}
        onMove={(by) => setTimes(times.map((one, i) => (i === pick ? moveTime(one, by) : one)))}
      />
      <p className="remind-told" role="status">
        {told}
      </p>
      <button type="button" className="gold-button" disabled={busy} onClick={() => void turnOn()}>
        {busy ? "One moment…" : reminder.isOn ? "Save" : "Remind me"}
      </button>
      {(isAsked || reminder.isOn) && (
        <button
          type="button"
          className="quiet-link"
          disabled={busy}
          onClick={() => {
            if (!reminder.isOn) {
              reminder.refuse();
              onClose();
            } else {
              reminder.turnOff();
              onDone("Reminder is off");
            }
          }}
        >
          {reminder.isOn ? "Turn it off" : "No reminder"}
        </button>
      )}
    </div>
  );
}

/** The row on You. When the phone is in the way, it says what to do about that. */
export function ReminderRow(props: {
  reminder: ReminderControls;
  onOpen: () => void;
  /** The way to back up first, for verses that would stay behind in the browser. */
  onBackUp: (() => void) | undefined;
}) {
  const { reminder } = props;
  const [open, setOpen] = useState(false);
  if (!reminder.isReady) return null;
  const close = () => setOpen(false);
  const isStuck = reminder.way !== "can";
  return (
    <>
      <button
        type="button"
        className="row"
        onClick={() => (isStuck ? setOpen(true) : props.onOpen())}
      >
        <RowText Icon={Bell} title="Daily reminder" />
        <span className="row-value">{reminder.isOn ? clockLabel(reminder.time) : "Off"}</span>
        <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
      </button>
      {open && isStuck && (
        <Sheet label="Daily reminder" onClose={close}>
          {reminder.way === "home" ? (
            <HomeHelp onBackUp={props.onBackUp} onClose={close} />
          ) : (
            <BlockedHelp onClose={close} />
          )}
        </Sheet>
      )}
    </>
  );
}

function Step({ line, children }: { line: string; children: ReactNode }) {
  return (
    <p className="help-step">
      <span>{line}</span>
      <strong>{children}</strong>
    </p>
  );
}

/** iPhones only let an app on the home screen send reminders, and it starts there without verses. */
function HomeHelp({
  onBackUp,
  onClose,
}: {
  onBackUp: (() => void) | undefined;
  onClose: () => void;
}) {
  return (
    <>
      <h2 className="backup-title">First, a home screen icon</h2>
      <p className="sheet-line">iPhones only let apps there remind you</p>
      <Step line="In your browser, tap Share, then">Add to Home Screen</Step>
      <Step line="Open Memible there, and tap">I’ve used Memible</Step>
      {onBackUp && <p className="sheet-line">Back up now, so your verses come along.</p>}
      <button type="button" className="gold-button" onClick={onBackUp ?? onClose}>
        {onBackUp ? "Back up" : "Got it"}
      </button>
      {onBackUp && (
        <button type="button" className="quiet-link" onClick={onClose}>
          Not now
        </button>
      )}
    </>
  );
}

function BlockedHelp({ onClose }: { onClose: () => void }) {
  const isApp = isApart() || window.matchMedia("(display-mode: standalone)").matches;
  return (
    <>
      <h2 className="backup-title">Reminders are blocked</h2>
      <p className="sheet-line">Your {isApp ? "phone" : "browser"} won’t let Memible send them</p>
      <Step line={isApp ? "In your phone’s settings, turn on" : "Next to the web address, allow"}>
        Notifications
      </Step>
      <button type="button" className="gold-button" onClick={onClose}>
        Got it
      </button>
    </>
  );
}

/** On the screen at the end of a day, until they have chosen. */
export function RemindPill({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="remind-pill" onClick={onOpen}>
      <span>
        <BellRing size={18} strokeWidth={2.6} aria-hidden="true" />
        Remind me
      </span>
    </button>
  );
}
