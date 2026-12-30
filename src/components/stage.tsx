import { Component, createRef, useLayoutEffect, type ReactElement, type RefObject } from "react";
import { glide, isCalm, removeAfter, SMOOTH, stillOf, type Still } from "@/lib/leaving";

const TIME = 500;
const FADE = 260;

/** From left to right in the bar at the bottom. */
const TABS = ["home", "mine", "ask", "you"];
/** How far in the other screens are. */
const DEPTH: Record<string, number> = {
  first: 1,
  old: 1,
  restore: 1,
  backup: 1,
  numbers: 1,
  impact: 1,
  remind: 1,
  add: 2,
  bundle: 3,
  find: 3,
  idea: 3,
  practice: 4,
  joined: 4,
};
const depthOf = (view: string) => DEPTH[view] ?? 0;

export type Move =
  "fade" | "tab-on" | "tab-back" | "on" | "back" | "up" | "down" | "next" | "front";

/** How one screen makes way for another. */
export function moveBetween(from: string, to: string): Move {
  const isSaying = (view: string) => view === "practice" || view === "joined";
  if (isSaying(from) && isSaying(to)) return "next";
  if (from === to) return to === "home" ? "front" : "fade";
  if (from === "splash") return "fade";
  const [was, is] = [TABS.indexOf(from), TABS.indexOf(to)];
  if (was >= 0 && is >= 0) return is > was ? "tab-on" : "tab-back";
  // These come up from the bottom, and have a cross to go back down.
  if (isSaying(to) || (to === "add" && was >= 0)) return "up";
  if (isSaying(from) || (from === "add" && is >= 0)) return "down";
  return depthOf(to) < depthOf(from) ? "back" : "on";
}

const aside = (x: string) => ({ transform: `translateX(${x})` });
/** A whole screen passing over another one. */
const EDGE = "0 0 40px color-mix(in srgb, var(--ink) 22%, transparent)";
const right = { ...aside("100%"), boxShadow: EDGE };
const bottom = { transform: "translateY(100%)", boxShadow: EDGE };
const gone = { opacity: 0 };

type Moving = {
  /** How the new one starts. */
  enter?: Keyframe;
  /** How the old one ends. */
  leave: Keyframe;
  leaveTime?: number;
  /** The new one passes over the old one, instead of the other way round. */
  isUnder?: boolean;
  /** Only these parts of both screens move. The rest of the old one fades. */
  parts?: string;
};

const MOVING: Record<Move, Moving> = {
  fade: { leave: gone },
  // The old one is gone before the new one is clear, so two screens never show at once.
  "tab-on": { enter: { ...aside("28px"), ...gone }, leave: gone, leaveTime: 140 },
  "tab-back": { enter: { ...aside("-28px"), ...gone }, leave: gone, leaveTime: 140 },
  on: { enter: right, leave: aside("-28%"), isUnder: true },
  back: { enter: aside("-28%"), leave: right },
  up: { enter: bottom, leave: {}, isUnder: true },
  down: { leave: bottom },
  // The bar at the top and the cards stay where they are, and the words move on.
  next: {
    enter: aside("112%"),
    leave: aside("-112%"),
    parts: ":scope > :not(.practice-top):not(.deck)",
  },
  front: { enter: { transform: "translateY(22px)" }, leave: gone, parts: ".front-card" },
};

/** Which parts of a screen move. */
function partsOf(screen: HTMLElement, parts: string | undefined): Element[] {
  return parts ? [...screen.querySelectorAll(parts)] : [screen];
}

/** Which parts of the old screen only fade. */
function restOf(copy: HTMLElement, move: Move): Element[] {
  return move === "next" ? [...copy.querySelectorAll(":scope > .practice-top, .deck")] : [copy];
}

type Props = { view: string; children: ReactElement };
/** What the old screen left behind: a copy when it moves, and how far everything was scrolled. */
type Left = { still: Still | undefined; page: number; inner: number } | null;

/**
 * Shows one screen, and moves smoothly to the next one. The new screen is there from the first
 * moment: phones only turn the microphone on inside the tap, so it can't wait for the old one.
 * A class, because only a class can look at the page just before React changes it.
 */
export class Stage extends Component<Props> {
  private room = createRef<HTMLSpanElement>();
  private leaving: Still | undefined;
  private lastTap = 0;

  private get screen(): HTMLElement | null {
    const screen = this.room.current?.nextElementSibling;
    return screen instanceof HTMLElement ? screen : null;
  }

  private isNew(before: Props): boolean {
    const { view, children } = this.props;
    return before.view !== view || before.children.key !== children.key;
  }

  override getSnapshotBeforeUpdate(before: Props): Left {
    if (!this.isNew(before) || !this.screen) return null;
    const left = { page: window.scrollY, inner: this.screen.scrollTop };
    // Without a tap it was the phone's own way back, and a swipe already moved the screen.
    const isTapped = performance.now() - this.lastTap < 1000;
    if (isCalm() || (!isTapped && before.view !== "splash")) return { still: undefined, ...left };
    const still = stillOf(this.screen);
    still.copy.classList.toggle("had-bar", this.screen.closest(".has-bar") !== null);
    return { still, ...left };
  }

  private noteTap = () => {
    this.lastTap = performance.now();
  };

  override componentDidMount() {
    this.paintBehind();
    window.addEventListener("click", this.noteTap, true);
    window.addEventListener("keydown", this.noteTap, true);
  }

  override componentWillUnmount() {
    window.removeEventListener("click", this.noteTap, true);
    window.removeEventListener("keydown", this.noteTap, true);
  }

  override componentDidUpdate(before: Props, _state: unknown, left: Left) {
    if (!this.isNew(before)) return;
    const move = moveBetween(before.view, this.props.view);
    // Another card on top of today's stack leaves the page where it was.
    if (move !== "front") window.scrollTo(0, 0);
    else if (left && this.screen) this.screen.scrollTop = left.inner;
    this.paintBehind();
    this.leaving?.copy.remove();
    this.leaving = undefined;
    if (left?.still && this.screen) this.play(this.screen, move, left.still, left.page);
  }

  private play(screen: HTMLElement, move: Move, still: Still, scrolled: number) {
    const { enter, leave, leaveTime = TIME, isUnder, parts } = MOVING[move];
    const { copy, settle } = still;
    copy.classList.toggle("is-under", isUnder === true);
    if (move === "next") copy.style.background = "none"; // The new words show from the start.
    copy.style.top = move === "front" ? "0" : `${-scrolled}px`;
    screen.parentElement?.append(copy);
    settle();
    this.leaving = still;
    for (const part of partsOf(copy, parts)) glide(part, leave, leaveTime);
    if (parts) for (const rest of restOf(copy, move)) glide(rest, gone, FADE);
    removeAfter(still, leaveTime);
    if (!enter) return;
    for (const part of partsOf(screen, parts)) {
      part.animate([enter, {}], { duration: TIME, easing: SMOOTH });
    }
  }

  /**
   * iPhones colour the strip above the page like whatever is behind it, and others like the
   * theme colour, so both follow the screen.
   */
  private paintBehind() {
    if (!this.screen) return;
    const style = getComputedStyle(this.screen);
    const color = style.getPropertyValue("--top-color").trim() || style.backgroundColor;
    document.documentElement.style.setProperty("--behind", color);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
  }

  override render() {
    return (
      <>
        <span ref={this.room} hidden />
        {this.props.children}
      </>
    );
  }
}

/** For something that comes and goes on a screen: leaves the way `play` says. */
export function useLeaving(
  ref: RefObject<HTMLElement | null>,
  play: (copy: HTMLElement, time: number) => void,
): void {
  useLayoutEffect(() => {
    const element = ref.current;
    const since = performance.now();
    return () => {
      // React also tries every effect once more while developing, right after it appeared.
      if (!element?.isConnected || isCalm() || performance.now() - since < 60) return;
      const still = stillOf(element);
      element.after(still.copy);
      still.settle();
      play(still.copy, FADE);
      removeAfter(still, FADE);
    };
    // Only when it goes away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
