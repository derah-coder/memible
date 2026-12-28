export type Verse = {
  id: string;
  reference: string;
  text: string;
  said: number;
  step: number;
  lastSaid: string;
  due: string;
};
export function shiftDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function parseDay(date: string): Date {
  return new Date(`${date}T12:00:00`);
}
const seed: [string, string, string, number, number, number, number][] = [
  [
    "ps119",
    "Psalm 119:11",
    "I have hidden Your word in my heart that I might not sin against You.",
    5,
    4,
    61,
    0,
  ],
  ["ps23", "Psalm 23:1", "The LORD is my shepherd; I shall not want.", 4, 3, 21, 0],
  [
    "phil4",
    "Philippians 4:6",
    "Be anxious for nothing, but in everything, by prayer and petition, with thanksgiving, present your requests to God.",
    3,
    2,
    7,
    0,
  ],
  [
    "rom12",
    "Romans 12:12",
    "Be joyful in hope, patient in affliction, persistent in prayer.",
    1,
    0,
    1,
    0,
  ],
  [
    "john15",
    "John 15:5",
    "I am the vine and you are the branches. The one who remains in Me, and I in him, will bear much fruit. For apart from Me you can do nothing.",
    2,
    1,
    1,
    3,
  ],
  [
    "josh1",
    "Joshua 1:9",
    "Have I not commanded you to be strong and courageous? Do not be afraid; do not be discouraged, for the LORD your God is with you wherever you go.",
    3,
    2,
    1,
    6,
  ],
  [
    "ps46",
    "Psalm 46:10",
    "Be still and know that I am God; I will be exalted among the nations, I will be exalted over the earth.",
    4,
    3,
    7,
    14,
  ],
];
export function starterVerses(today: Date): Verse[] {
  return seed.map(([id, reference, text, said, step, ago, next]) => ({
    id,
    reference,
    text,
    said,
    step,
    lastSaid: dayKey(shiftDays(today, -ago)),
    due: dayKey(shiftDays(today, next)),
  }));
}
