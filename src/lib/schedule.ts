import { dayKey, parseDay, shiftDays, type Verse } from "./verses";
export const levels = ["Read", "Gaps", "Letters", "Memory"] as const;
export type Level = (typeof levels)[number];
export function suggestedLevel(said: number): Level {
  return said === 0 ? "Read" : said <= 2 ? "Gaps" : said === 3 ? "Letters" : "Memory";
}
export function nextReview(
  verse: Verse,
  missed: boolean,
  today: Date,
): { step: number; due: string } {
  const step = Math.max(0, Math.min(7, verse.step + (missed ? -1 : 1)));
  let date: Date;
  if (step < 4) date = shiftDays(today, [1, 3, 7, 21][step] ?? 1);
  else {
    date = new Date(today);
    const months = step === 4 ? 2 : step === 5 ? 6 : 12;
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + months);
    date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  }
  return { step, due: dayKey(date) };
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
export function agoLabel(value: string, today: Date): string {
  const days = daysBetween(today, parseDay(value));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 28) return `${Math.floor(days / 7)} ${days < 14 ? "week" : "weeks"} ago`;
  return `${Math.max(1, Math.round(days / 30))} ${days < 45 ? "month" : "months"} ago`;
}
export function dueVerses(verses: Verse[], today: Date): Verse[] {
  return verses
    .filter((v) => v.due <= dayKey(today))
    .sort((a, b) => a.lastSaid.localeCompare(b.lastSaid));
}
