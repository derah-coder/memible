import { useEffect, useRef } from "react";

export type Notice = { text: string; undo?: () => void };

/** One line at the bottom of the screen that goes away by itself. */
export function Toast({ notice, onDone }: { notice: Notice; onDone: () => void }) {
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
    <div role="status" className="toast">
      <span>{notice.text}</span>
      {notice.undo && (
        <button type="button" onClick={notice.undo}>
          Undo
        </button>
      )}
    </div>
  );
}
