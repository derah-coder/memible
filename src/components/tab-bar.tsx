import {
  BookOpen,
  ChartNoAxesColumnIncreasing,
  Plus,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { tabs, type Tab } from "@/lib/tabs";

type Item = { tab: Tab; label: string; Icon: LucideIcon };

/** The middle is for adding. */
const LEFT: Item[] = [
  { tab: "home", label: "Today", Icon: Sun },
  { tab: "mine", label: "My verses", Icon: BookOpen },
];
const RIGHT: Item[] = [
  { tab: "progress", label: "Progress", Icon: ChartNoAxesColumnIncreasing },
  { tab: "you", label: "You", Icon: UserRound },
];
const placeOf = (tab: Tab) => tabs.indexOf(tab) + (RIGHT.some((item) => item.tab === tab) ? 1 : 0);

/** The bar at the bottom of the four main screens. It slides away while there is something to do. */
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
      <Icon size={25} strokeWidth={2.4} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <nav className="tab-bar" aria-label="Main" data-away={tab ? undefined : ""} inert={!tab}>
      {tab && (
        <span
          className="tab-mark"
          style={{ "--place": placeOf(tab) } as CSSProperties}
          aria-hidden="true"
        />
      )}
      {LEFT.map(button)}
      <button type="button" className="tab tab-add" aria-label="Add verses" onClick={onAdd}>
        <span>
          <Plus size={34} strokeWidth={2.8} aria-hidden="true" />
        </span>
        Add
      </button>
      {RIGHT.map(button)}
    </nav>
  );
}
