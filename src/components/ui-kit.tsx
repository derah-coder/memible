/** Small pieces shared by more than one screen. */
import { Check, ChevronLeft, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** The close button, title and an optional button on the right. */
export function ScreenTop(props: {
  title: string;
  sub?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  /** An arrow instead of a cross, for one step of the way in. */
  isStep?: boolean;
  action?: ReactNode;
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
  const sheet = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement;
    sheet.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return (
    <div className="sheet-layer">
      <button type="button" className="sheet-shade" aria-label="Close" onClick={onClose} />
      <section ref={sheet} className="sheet" role="dialog" aria-label={label} tabIndex={-1}>
        {children}
      </section>
    </div>
  );
}

/** The bar that rises once something is picked. */
export function ActionBar({ children }: { children: ReactNode }) {
  return <section className="action-bar">{children}</section>;
}

/** Adding needs the Bible's words, and those need internet the first time. */
export function NoInternet({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="no-internet" role="status">
      <h2>No internet</h2>
      <p>You need it to add verses. Your cards still work.</p>
      <button type="button" className="gold-button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
