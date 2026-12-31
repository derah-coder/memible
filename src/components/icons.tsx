/** The few icons drawn for Memible. The rest come from lucide-react. */
type Props = { size?: number; weight?: number };

export function Speaker({ size = 20, weight = 2.4 }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M18 6.2a8.2 8.2 0 0 1 0 11.6" />
    </svg>
  );
}

/** Marks what AI does. */
export function Sparkle({ size = 20 }: Props) {
  return (
    <svg className="sparkle" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M10 3.5c.9 5.1 2.9 7.1 8 8-5.1.9-7.1 2.9-8 8-.9-5.1-2.9-7.1-8-8 5.1-.9 7.1-2.9 8-8Z" />
      <path d="M19 1.5c.4 2.2 1.3 3.1 3.5 3.5-2.2.4-3.1 1.3-3.5 3.5-.4-2.2-1.3-3.1-3.5-3.5 2.2-.4 3.1-1.3 3.5-3.5Z" />
    </svg>
  );
}

/** A small sun: known by heart. */
export function SmallSun({ size = 20 }: Props) {
  return (
    <svg
      className="small-sun"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      strokeWidth="2.4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </svg>
  );
}
