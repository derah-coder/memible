import { useEffect } from "react";

/**
 * Keeps --visible at the height that isn't covered by the phone's keyboard, so the box being
 * typed in stays just above it.
 */
export function useVisibleHeight(on: boolean) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty("--visible", `${Math.round(view.height)}px`);
      window.scrollTo(0, 0); // Phones push the page up to make room. It already fits.
    };
    update();
    view.addEventListener("resize", update);
    return () => {
      view.removeEventListener("resize", update);
      root.style.removeProperty("--visible");
    };
  }, [on]);
}
