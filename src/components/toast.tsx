import { useEffect, useRef } from "react";
import { useLeaving } from "./stage";
import { glide } from "@/lib/leaving";

export type Notice = { text: string; undo?: () => void };

/** One line at the bottom of the screen that goes away by itself. */
export function Toast({ notice, onDone }: { notice: Notice; onDone: () => void }) {
  const line = useRef<HTMLDivElement>(null);
  useLeaving(line, (copy, time) => glide(copy, { opacity: 0, translate: "0 12px" }, time));
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    // Longer when there is something to tap.
    const timer = setTimeout(() => done.current(), notice.undo ? 6000 : 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <div ref={line} role="status" className="toast">
      <span>{notice.text}</span>
      {notice.undo && (
        <button type="button" onClick={notice.undo}>
          Undo
        </button>
      )}
    </div>
  );
}
