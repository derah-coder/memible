/**
 * React takes things off the screen at once, so nothing can be seen leaving. Here a still copy
 * takes its place for a moment and leaves instead. It can't be tapped, and what comes after it
 * works right away.
 */

export const SMOOTH = "cubic-bezier(0.32, 0.72, 0, 1)";

export function isCalm(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type Still = {
  copy: HTMLElement;
  /** Puts scrolled parts where they were. Only works once the copy is on the page. */
  settle: () => void;
};

const isTyped = (element: HTMLElement): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

/** A copy that looks exactly like it does now, even half way through an animation. */
export function stillOf(element: HTMLElement): Still {
  const copy = element.cloneNode(true) as HTMLElement;
  const from = [element, ...element.querySelectorAll<HTMLElement>("*")];
  const to = [copy, ...copy.querySelectorAll<HTMLElement>("*")];
  for (const animation of element.getAnimations({ subtree: true })) {
    const effect = animation.effect;
    if (!(effect instanceof KeyframeEffect) || effect.pseudoElement) continue;
    const twin = to[from.indexOf(effect.target as HTMLElement)];
    if (!twin) continue;
    const now = getComputedStyle(effect.target as HTMLElement);
    const names =
      animation instanceof CSSTransition
        ? [animation.transitionProperty]
        : ["opacity", "transform"];
    for (const name of names) twin.style.setProperty(name, now.getPropertyValue(name));
  }
  const scrolled: [HTMLElement, number, number][] = [];
  from.forEach((one, i) => {
    const twin = to[i];
    if (!twin) return;
    if (one.scrollTop > 0 || one.scrollLeft > 0)
      scrolled.push([twin, one.scrollTop, one.scrollLeft]);
    // What was typed isn't part of a clone.
    if (isTyped(one) && isTyped(twin)) twin.value = one.value;
  });
  copy.classList.add("is-leaving");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  const settle = () =>
    scrolled.forEach(([twin, top, left]) => {
      twin.scrollTop = top;
      twin.scrollLeft = left;
    });
  return { copy, settle };
}

/** Moves something to how the frame says, from how it is now. */
export function glide(element: Element, frame: Keyframe, duration: number): void {
  element.animate([frame], { duration, easing: SMOOTH, fill: "forwards" });
}

/** Takes the copy away again. A timer, because animations stop while the app isn't showing. */
export function removeAfter({ copy }: Still, duration: number): void {
  setTimeout(() => copy.remove(), duration);
}
