/** Small pieces shared by more than one screen. */
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronLeft, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Sunrise } from "./memible-art";
import { useLeaving } from "./stage";
import { glide } from "@/lib/leaving";

/** The title of one of the four main screens, and an optional button on the right. */
export function TabTop({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="topbar">
      <h1>{title}</h1>
      {action}
    </header>
  );
}

/** The close button and title of every other screen. */
export function ScreenTop(props: {
  title: string;
  sub?: ReactNode;
  /** An optional button on the right. */
  action?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  /** An arrow instead of a cross, for one step of the way in. */
  isStep?: boolean;
}) {
  return (
    <header className="screen-top">
      <button type="button" className="close" aria-label={props.closeLabel} onClick={props.onClose}>
        {props.isStep ? (
          <ChevronLeft size={28} strokeWidth={2.6} />
        ) : (
          <X size={26} strokeWidth={2.6} />
        )}
      </button>
      <div className="screen-title">
        <h1>{props.title}</h1>
        {props.action}
      </div>
      {props.sub && <p className="screen-sub">{props.sub}</p>}
    </header>
  );
}

/** The ring that fills with a tick when something is picked. */
export function Tick({ on }: { on: boolean }) {
  return (
    <span className={`tick ${on ? "is-on" : ""}`} aria-hidden="true">
      {on && <Check size={15} strokeWidth={4} />}
    </span>
  );
}

/** A panel that slides over the bottom of the screen. */
export function Sheet(props: { label: string; onClose: () => void; children: ReactNode }) {
  const { label, onClose, children } = props;
  const layer = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  useLeaving(layer, (copy, time) => {
    const [shade, panel] = copy.children;
    if (shade) glide(shade, { opacity: 0 }, time);
    if (panel) glide(panel, { transform: "translateY(100%)" }, time);
  });
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement;
    // It is still below the screen, and the page must not jump down to it.
    sheet.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div ref={layer} className="sheet-layer">
      <button type="button" className="sheet-shade" aria-label="Close" onClick={onClose} />
      <section ref={sheet} className="sheet" role="dialog" aria-label={label} tabIndex={-1}>
        {children}
      </section>
    </div>
  );
}

/** Verses that follow each other can be one card, or come one after another. */
export function TogetherPicker(props: { value: boolean; onChange: (together: boolean) => void }) {
  return (
    <div className="together" role="group" aria-label="How to learn them">
      {[true, false].map((one) => (
        <button
          key={String(one)}
          type="button"
          aria-pressed={props.value === one}
          onClick={() => props.onChange(one)}
        >
          {one ? "All together" : "One at a time"}
        </button>
      ))}
    </div>
  );
}

/** The bar that rises once something is picked. */
export function ActionBar({ children }: { children: ReactNode }) {
  return <section className="action-bar">{children}</section>;
}

/** Adding needs the Bible's words, and those need internet the first time. */
export function NoInternet({ onRetry, isNew }: { onRetry: () => void; isNew?: boolean }) {
  const navigate = useNavigate();
  const goHome = () =>
    void navigate({
      to: "/",
      search: ({ view: _view, card: _card, bundle: _bundle, ...rest }) => rest,
      replace: true,
    });
  return (
    <div className="no-internet">
      <Sunrise still cloudy />
      <section role="status">
        <h2>No internet</h2>
        <p>
          You need it to add verses.
          {!isNew && (
            <>
              <br />
              Your cards still work.
            </>
          )}
        </p>
        <button type="button" className="gold-button" onClick={isNew ? onRetry : goHome}>
          {isNew ? "Try again" : "Say today’s cards"}
        </button>
        <button type="button" className="panel-link" onClick={isNew ? goHome : onRetry}>
          {isNew ? "Go back" : "Try again"}
        </button>
      </section>
    </div>
  );
}
