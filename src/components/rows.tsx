/** The rows on the You screen: an icon, a name, and the thing it sets. */
import { ChevronsUpDown, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

export function RowText(props: { Icon: LucideIcon; title: string; hint?: string | undefined }) {
  const { Icon, title, hint } = props;
  return (
    <>
      <span className="row-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={2.5} />
      </span>
      <span className="row-text">
        <strong>{title}</strong>
        {hint && <span>{hint}</span>}
      </span>
    </>
  );
}

/** Rows that belong together, under a small name. */
export function RowGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="row-group" aria-labelledby={id}>
      <h2 id={id}>{label}</h2>
      <div className="rows">{children}</div>
    </section>
  );
}

export function SwitchRow(props: {
  Icon: LucideIcon;
  title: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const { on, onChange, ...text } = props;
  return (
    <button
      type="button"
      className="row"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
    >
      <RowText {...text} />
      <span className="switch" aria-hidden="true" />
    </button>
  );
}

/** Opens the phone's own list of choices, which lies over the whole row and can't be seen. */
export function PickRow<T extends string>(props: {
  Icon: LucideIcon;
  title: string;
  hint?: string;
  value: T;
  options: readonly (readonly [value: T, label: string])[];
  onChange: (value: T) => void;
}) {
  const { value, options, onChange, ...text } = props;
  return (
    <div className="row row-pick">
      <RowText {...text} />
      <span className="row-value" aria-hidden="true">
        {options.find(([one]) => one === value)?.[1]}
      </span>
      <ChevronsUpDown size={18} strokeWidth={2.6} aria-hidden="true" />
      <select
        aria-label={text.title}
        value={value}
        onChange={(event) => {
          const picked = options.find(([one]) => one === event.target.value);
          if (picked) onChange(picked[0]);
        }}
      >
        {options.map(([one, label]) => (
          <option key={one} value={one}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}
