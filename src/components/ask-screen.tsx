import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { RisingSun } from "./memible-art";
import { ActionBar, NoInternet, ScreenTop, TabTop, Tick } from "./ui-kit";
import type { Picked } from "./add-screen";
import { useVerses } from "@/hooks/use-bible";
import { ideas, soundsInDanger, topicFor, topics } from "@/lib/picks";

/** "What's on your mind?": in their own words, or one of four cards. */
export function AskScreen(props: {
  onTopic: (id: string) => void;
  /** Left out when the bar at the bottom shows. */
  onClose: (() => void) | undefined;
}) {
  const { onTopic, onClose } = props;
  const [typed, setTyped] = useState("");
  const [answer, setAnswer] = useState<"none" | "help" | undefined>();
  const look = () => {
    if (!typed.trim()) return;
    if (soundsInDanger(typed)) setAnswer("help");
    else {
      const topic = topicFor(typed);
      if (topic) onTopic(topic.id);
      else setAnswer("none");
    }
  };
  return (
    <div className="ask-screen">
      {onClose ? (
        <ScreenTop title="What’s on your mind?" closeLabel="Back" onClose={onClose} />
      ) : (
        <TabTop title="What’s on your mind?" />
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          look();
        }}
      >
        <label htmlFor="mind" className="sr-only">
          What’s on your mind?
        </label>
        <input
          id="mind"
          type="text"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Like starting a new job"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setAnswer(undefined);
          }}
        />
        {typed.trim() && !answer && (
          <button type="submit" className="gold-button">
            Find verses
          </button>
        )}
        {answer === "none" && (
          <p className="nothing-close" aria-live="polite">
            Nothing close yet. Try it in other words.
          </p>
        )}
      </form>
      <RisingSun />
      {answer === "help" ? (
        <section className="help-card" aria-live="polite">
          <h2>Please talk to someone now</h2>
          <p>You matter, and you don’t have to carry this alone.</p>
          <a className="gold-button" href="tel:988">
            Call 988
          </a>
          <a className="panel-link" href="sms:988">
            Text 988
          </a>
          <button type="button" className="panel-link" onClick={() => onTopic("alone")}>
            Show me verses
          </button>
        </section>
      ) : (
        <nav className="idea-cards" aria-label="Ideas to start from">
          {ideas.map(({ id, label }) => (
            <button key={id} type="button" onClick={() => onTopic(id)}>
              {label}
              <ChevronRight size={22} strokeWidth={2.8} />
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

const AT_ONCE = 4;

/** Four verses for a topic, all picked to begin with. */
export function IdeaScreen(props: {
  topicId: string;
  verb: "Add" | "Start";
  onPick: (picked: Picked) => void;
  onClose: () => void;
}) {
  const topic = topics.find(({ id }) => id === props.topicId) ?? topics[0];
  const [page, setPage] = useState(0);
  const [out, setOut] = useState<string[]>([]);
  const ids = topic?.verseIds ?? [];
  const { verses, failed, retry } = useVerses(ids.slice(page * AT_ONCE, (page + 1) * AT_ONCE));
  const kept = verses.filter((verse) => !out.includes(verse.id));
  const name = topic?.name ?? "";
  return (
    <div className="idea-screen">
      <ScreenTop
        title={name}
        sub="Tap one to leave it out."
        closeLabel="Back"
        onClose={props.onClose}
      />
      {failed && <NoInternet onRetry={retry} />}
      <section className="verse-list" aria-label="Suggested verses">
        {verses.map((verse) => {
          const on = !out.includes(verse.id);
          return (
            <button
              key={verse.id}
              type="button"
              className="idea-row"
              aria-pressed={on}
              onClick={() => setOut(on ? [...out, verse.id] : out.filter((id) => id !== verse.id))}
            >
              <span className="idea-top">
                {verse.reference}
                <Tick on={on} />
              </span>
              <span className="idea-text">{verse.text}</span>
            </button>
          );
        })}
      </section>
      {verses.length > 0 && (
        <ActionBar>
          {kept.length > 0 && (
            <button
              type="button"
              className="gold-button"
              onClick={() => props.onPick({ verses: kept, name, mixed: true })}
            >
              {props.verb} {kept.length === 1 ? "this verse" : `${kept.length} verses`}
            </button>
          )}
          <button
            type="button"
            className="quiet-link"
            onClick={() => {
              setPage((page + 1) % Math.ceil(ids.length / AT_ONCE));
              setOut([]);
            }}
          >
            Show me different ones
          </button>
        </ActionBar>
      )}
    </div>
  );
}
