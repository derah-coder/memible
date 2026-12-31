import { ChevronLeft, ChevronRight, CloudUpload } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Book, Sunrise } from "./memible-art";
import { RowText } from "./rows";
import { Sheet } from "./ui-kit";
import type { BackupControls } from "@/hooks/use-backup";
import { countVerses, waitingFor } from "@/lib/backup";
import { BackupError, isApart } from "@/lib/cloud";
import { capitalize, dateLabel, dayKey } from "@/lib/days";
import type { Progress } from "@/lib/plan";
import { comingVerses, dueVerses } from "@/lib/schedule";

/** How many numbers there can be is set on the server, and the app isn't told. */
const LEAST = 6;
const MOST = 10;
const STACK = 5;

function sayTrouble(error: unknown, refused = "That didn’t work. Try again."): string {
  switch (error instanceof BackupError ? error.trouble : "other") {
    case "offline":
      return "No internet. Try again.";
    case "wait":
      return "Wait a minute, then try again.";
    case "refused":
      return refused;
    default:
      return "That didn’t work. Try again.";
  }
}

/** Verses on cards that slide into a Bible. */
function Cards({ names }: { names: string[] }) {
  return (
    <div className="backup-cards" aria-hidden="true">
      {Array.from({ length: STACK }, (_, i) => (
        <span key={i}>{names[i]}</span>
      ))}
      <Book />
    </div>
  );
}

/** The way in: an email, then the link in it. Opened elsewhere, that link gives numbers. */
function EmailSteps(props: {
  backup: BackupControls;
  from: "backup" | "restore";
  /** Verses on the cards behind the form. None leaves them blank. */
  names: string[];
  title: ReactNode;
  line: string;
  button: string;
  onCode: (email: string, code: string) => Promise<void>;
  /** The way out of the email step. The code step goes back to the email. */
  leave: ReactNode;
  /** Goes on without waiting for the email. The link in it still works afterwards. */
  onward?: { label: string; go: () => void };
}) {
  const { backup, onward } = props;
  const sentTo = waitingFor(backup);
  // One that was sent to before, but never finished.
  const [email, setEmail] = useState(backup.sent?.to ?? "");
  const [code, setCode] = useState("");
  const [hasNumbers, setHasNumbers] = useState(isApart);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState("");

  const tryTo = async (work: () => Promise<void>, refused = "That email didn’t work.") => {
    setBusy(true);
    setTold("");
    try {
      await work();
    } catch (error) {
      setTold(sayTrouble(error, refused));
      setCode("");
    }
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (busy) return;
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setTold("That doesn’t look like an email.");
      return;
    }
    void tryTo(() => backup.send(address, props.from));
  };
  const finish = (numbers: string) => {
    if (busy || !sentTo) return;
    if (numbers.length < LEAST) setTold("There are more numbers than that.");
    else void tryTo(() => props.onCode(sentTo, numbers), "Those numbers didn’t match.");
  };
  const enter = (typed: string) => {
    const next = typed.replace(/\D/g, "").slice(0, MOST);
    setCode(next);
    if (next.length - code.length >= LEAST)
      finish(next); // Pasted, so that's all of them.
    else if (next) setTold("");
  };
  // Back from the link in the email: there is nothing left to type.
  const linkedTo = backup.linked ? sentTo : undefined;
  const finished = useRef(false);
  useEffect(() => {
    if (!linkedTo || finished.current) return;
    finished.current = true;
    void tryTo(() => props.onCode(linkedTo, ""), "That link didn’t work.");
  });
  const changeEmail = () => {
    setCode("");
    setTold("");
    setEmail(sentTo ?? "");
    backup.change({ sent: undefined });
  };

  return (
    <div className="backup">
      <div className="backup-bar">
        {sentTo ? (
          <>
            <button type="button" className="close" aria-label="Back" onClick={changeEmail}>
              <ChevronLeft size={28} strokeWidth={2.6} />
            </button>
            {hasNumbers && onward && (
              <button type="button" className="text-link" disabled={busy} onClick={onward.go}>
                Later
              </button>
            )}
          </>
        ) : (
          props.leave
        )}
      </div>
      {sentTo ? (
        <section>
          <h1>Check your email</h1>
          <p>
            Tap the link we sent to
            <strong>{sentTo}</strong>
          </p>
          {hasNumbers && (
            <>
              <p className="or-code">then type the numbers it shows</p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  finish(code);
                }}
                noValidate
              >
                <input
                  className="email code-numbers"
                  aria-label="The numbers"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={code}
                  readOnly={busy}
                  onChange={(event) => enter(event.target.value)}
                />
                <button type="submit" className="gold-button" disabled={busy}>
                  Finish
                </button>
              </form>
            </>
          )}
          <p className="code-told" role="status">
            {busy ? "One moment…" : told}
          </p>
          {!hasNumbers && onward && (
            <button type="button" className="gold-button" disabled={busy} onClick={onward.go}>
              {onward.label}
            </button>
          )}
          <div className="code-links">
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() =>
                void tryTo(async () => {
                  await backup.send(sentTo, props.from);
                  setCode("");
                  setTold("Sent again.");
                })
              }
            >
              Send again
            </button>
            <button type="button" className="text-link" disabled={busy} onClick={changeEmail}>
              Wrong email?
            </button>
          </div>
          {!hasNumbers && (
            <button type="button" className="text-link" onClick={() => setHasNumbers(true)}>
              I have the numbers
            </button>
          )}
        </section>
      ) : (
        <section>
          <h1>{props.title}</h1>
          <p role="status">{told || props.line}</p>
          <form onSubmit={submit} noValidate>
            <input
              className="email"
              aria-label="Your email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="Your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <button type="submit" className="gold-button" disabled={busy}>
              {busy ? "One moment…" : props.button}
            </button>
          </form>
        </section>
      )}
      <Cards names={props.names} />
    </div>
  );
}

/** The link opened here, but it was asked for in another browser or in the app. */
export function NumbersScreen(props: { numbers: string; onClose: () => void }) {
  const { numbers, onClose } = props;
  const half = Math.ceil(numbers.length / 2);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(numbers);
    setCopied(true);
  };
  return (
    <div className="backup">
      <div className="backup-bar">
        <button type="button" className="text-link" onClick={onClose}>
          Close
        </button>
      </div>
      <section>
        <h1>One more step</h1>
        <p>
          Go back to Memible and type these
          <br />
          where it says “Check your email”
        </p>
        <p className="sr-only">{[...numbers].join(" ")}</p>
        <div className="email code-numbers" aria-hidden="true">
          <span>{numbers.slice(0, half)}</span>
          <span>{numbers.slice(half)}</span>
        </div>
        <button
          type="button"
          className="gold-button"
          onClick={() => void copy().catch(() => undefined)}
        >
          {copied ? "Copied" : "Copy the numbers"}
        </button>
      </section>
      <Cards names={[]} />
    </div>
  );
}

const inOrder = (progress: Progress, today: Date) => [
  ...dueVerses(progress.verses, today),
  ...comingVerses(progress.verses, today),
];

/** Turning backup on: from You, or asked for by itself once a verse is done. */
export function KeepScreen(props: {
  backup: BackupControls;
  progress: Progress;
  today: Date;
  isAsked: boolean;
  /** There are more cards to say after this. */
  hasNext: boolean;
  onClose: () => void;
}) {
  const { backup, progress, today, isAsked, hasNext, onClose } = props;
  const [done, setDone] = useState(false);
  // The link in the email opens another tab, and that one may have finished it.
  if (done || (backup.email && !backup.sent)) {
    const count = countVerses(progress);
    return (
      <div className="backup-done">
        <Sunrise still ticked cards={STACK} />
        <section>
          <h1>Your verses are safe</h1>
          <p>{count === 1 ? "This one" : `All ${count}`}, and every one you add</p>
          <button type="button" className="gold-button" onClick={onClose}>
            {hasNext ? "Keep going" : "Done"}
          </button>
        </section>
      </div>
    );
  }
  return (
    <EmailSteps
      backup={backup}
      from="backup"
      names={inOrder(progress, today).map(({ reference }) => reference)}
      title={
        isAsked ? (
          <>
            Save your
            <br />
            progress
          </>
        ) : (
          <>
            Lose your phone,
            <br />
            keep your verses
          </>
        )
      }
      line="Just your email. No password."
      button={isAsked ? "Save my progress" : "Back up my verses"}
      onCode={async (email, code) => {
        await backup.keep(email, code);
        setDone(true);
      }}
      leave={
        <button type="button" className="text-link" onClick={onClose}>
          Not now
        </button>
      }
      onward={{ label: hasNext ? "Keep going" : "Got it", go: onClose }}
    />
  );
}

/** Getting verses back on a new phone. */
export function RestoreScreen(props: {
  backup: BackupControls;
  progress: Progress;
  today: Date;
  onClose: () => void;
}) {
  const { backup, progress, today, onClose } = props;
  const [found, setFound] = useState<{ email: string; count: number } | undefined>();

  if (found?.count === 0) {
    return (
      <div className="backup-done is-none">
        <Sunrise still low />
        <section>
          <h1>No verses here</h1>
          <p>
            Nothing is backed up with
            <br />
            {found.email}
          </p>
          <button type="button" className="gold-button" onClick={() => setFound(undefined)}>
            Try another email
          </button>
          <button type="button" className="panel-link" onClick={onClose}>
            Start fresh
          </button>
        </section>
      </div>
    );
  }
  if (found) {
    const todayKey = dayKey(today);
    return (
      <div className="backup-done is-back">
        <Sunrise still high />
        <ul className="back-cards" aria-hidden="true">
          {inOrder(progress, today)
            .slice(0, STACK)
            .map((verse) => {
              const isDue = verse.due <= todayKey;
              return (
                <li key={verse.id} className={isDue ? "is-due" : ""}>
                  {isDue && <span className="due-dot" />}
                  <strong>{verse.reference}</strong>
                  <span>{isDue ? "Today" : capitalize(dateLabel(verse.due, today))}</span>
                </li>
              );
            })}
        </ul>
        <Book />
        <section>
          <h1>{found.count === 1 ? "1 verse is back" : `${found.count} verses are back`}</h1>
          <p>Right where you left {found.count === 1 ? "it" : "them"}</p>
          <button type="button" className="gold-button" onClick={onClose}>
            See today’s cards
          </button>
        </section>
      </div>
    );
  }
  return (
    <EmailSteps
      backup={backup}
      from="restore"
      names={[]}
      title={
        <>
          Get your
          <br />
          verses back
        </>
      }
      line="Which email did you use?"
      button="Find my verses"
      onCode={async (email, code) => {
        setFound({ email, count: await backup.restore(email, code) });
      }}
      leave={
        <button type="button" className="close" aria-label="Back" onClick={onClose}>
          <ChevronLeft size={28} strokeWidth={2.6} />
        </button>
      }
    />
  );
}

/** The line about the backup on You, and what it opens. */
export function BackupRow(props: {
  backup: BackupControls;
  progress: Progress;
  onStart: () => void;
  onNotice: (line: string) => void;
}) {
  const { backup, onNotice } = props;
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!backup.isReady) return null;
  const isSent = waitingFor(backup) !== undefined;

  const close = () => {
    setOpen(false);
    setAsking(false);
  };
  const stop = async () => {
    setBusy(true);
    try {
      await backup.stop();
      close();
      onNotice("Backup deleted");
    } catch (error) {
      close();
      onNotice(sayTrouble(error));
    }
    setBusy(false);
  };
  const count = countVerses(props.progress);
  const verses = count === 1 ? "1 verse" : `${count} verses`;
  return (
    <>
      <button
        type="button"
        className="row"
        onClick={() => (backup.email ? setOpen(true) : props.onStart())}
      >
        <RowText
          Icon={CloudUpload}
          title={!backup.email ? "Back up" : backup.unsaved ? "Backing up" : "Backed up"}
          hint={
            backup.email ?? (isSent ? "Check your email to finish" : "If you ever lose your phone")
          }
        />
        <ChevronRight size={20} strokeWidth={2.6} aria-hidden="true" />
      </button>
      {open && backup.email && (
        <Sheet label="Backup" onClose={close}>
          {asking ? (
            <>
              <h2 className="backup-title">Delete the backup?</h2>
              <p className="sheet-line">Your verses stay on this phone</p>
              <button type="button" className="gold-button" onClick={close}>
                Keep it
              </button>
              <button
                type="button"
                className="quiet-link"
                disabled={busy}
                onClick={() => void stop()}
              >
                {busy ? "One moment…" : "Delete it"}
              </button>
            </>
          ) : (
            <>
              <h2 className="backup-title">
                {backup.unsaved ? `Backing up ${verses}` : `${verses} backed up`}
              </h2>
              <p className="sheet-line">
                {backup.unsaved ? "It finishes when you’re online" : backup.email}
              </p>
              <div className="new-phone">
                <p>On a new phone, tap</p>
                <strong>I’ve used Memible</strong>
              </div>
              <button type="button" className="gold-button" onClick={close}>
                Done
              </button>
              <button type="button" className="quiet-link" onClick={() => setAsking(true)}>
                Stop and delete the backup
              </button>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
