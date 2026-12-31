import { BookOpen, Plus, Sun, UserRound, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

export type Tab = "home" | "mine" | "you";

type Item = { tab: Tab; label: string; Icon: LucideIcon };

const left: Item[] = [
  { tab: "home", label: "Today", Icon: Sun },
  { tab: "mine", label: "My verses", Icon: BookOpen },
];
const right: Item[] = [{ tab: "you", label: "You", Icon: UserRound }];
/** The third place is for adding. */
const PLACE: Record<Tab, number> = { home: 0, mine: 1, you: 3 };

/** The bar at the bottom of the three main screens. It slides away while there is something to do. */
export function TabBar(props: {
  /** Nothing hides the bar. */
  tab: Tab | undefined;
  onTab: (tab: Tab) => void;
  onAdd: () => void;
}) {
  const { tab, onTab, onAdd } = props;
  const button = ({ tab: own, label, Icon }: Item) => (
    <button
      key={own}
      type="button"
      className="tab"
      aria-current={tab === own ? "page" : undefined}
      onClick={() => onTab(own)}
    >
      <Icon size={24} strokeWidth={2.4} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <nav className="tab-bar" aria-label="Main" data-away={tab ? undefined : ""} inert={!tab}>
      {tab && (
        <span
          className="tab-mark"
          style={{ "--place": PLACE[tab] } as CSSProperties}
          aria-hidden="true"
        />
      )}
      {left.map(button)}
      <button type="button" className="tab tab-add" aria-label="Add verses" onClick={onAdd}>
        <span>
          <Plus size={22} strokeWidth={3} aria-hidden="true" />
        </span>
        Add
      </button>
      {right.map(button)}
    </nav>
  );
}
