export function shiftDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** A month later, or the last day of that month when it is shorter. */
export function shiftMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function parseDay(date: string): Date {
  return new Date(`${date}T12:00:00`);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round(
    (Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) -
      Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) /
      86400000,
  );
}

export function dateLabel(value: string, today: Date): string {
  const date = parseDay(value);
  const days = daysBetween(date, today);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return date.toLocaleDateString(
    "en-US",
    days > 1 && days < 7 ? { weekday: "long" } : { month: "long", day: "numeric" },
  );
}

export function monthLabel(value: string): string {
  return parseDay(value).toLocaleDateString("en-US", { month: "long" });
}

/** "Back tomorrow", "Back on Friday". */
export function backLabel(value: string, today: Date): string {
  const label = dateLabel(value, today);
  return label === "today" || label === "tomorrow" ? `Back ${label}` : `Back on ${label}`;
}

export function agoLabel(value: string, today: Date): string {
  const days = daysBetween(today, parseDay(value));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 28) return `${Math.floor(days / 7)} ${days < 14 ? "week" : "weeks"} ago`;
  return `${Math.max(1, Math.round(days / 30))} ${days < 45 ? "month" : "months"} ago`;
}

export function capitalize(label: string): string {
  return label.charAt(0).toUpperCase() + label.slice(1);
}
