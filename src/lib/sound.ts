/**
 * How words sound, roughly. Phones write down what they think was said, and "theirs is",
 * "there's" and "this is" sound nearly the same, so spelling is the wrong thing to compare.
 */

/** Words that aren't said the way they are written. One letter is one sound. */
const SPECIAL: Record<string, string> = {
  one: "wun",
  once: "wuns",
  of: "uv",
  who: "hu",
  whom: "hum",
  whose: "huz",
  whole: "hol",
  two: "tu",
  to: "tu",
  do: "du",
  you: "yu",
  your: "yor",
  are: "ar",
  hour: "aur",
  heir: "er",
  heirs: "erz",
  the: "Du",
  their: "Der",
  theirs: "Derz",
  there: "Der",
  this: "Dis",
  that: "Dat",
  these: "Diz",
  those: "Doz",
  they: "De",
  me: "mi",
  be: "bi",
  he: "hi",
  she: "Si",
  we: "wi",
  them: "Dem",
  then: "Den",
  than: "Dan",
  thus: "Dus",
  is: "iz",
  his: "hiz",
  as: "az",
  has: "haz",
  was: "waz",
  does: "duz",
  said: "sed",
  says: "sez",
  people: "pipl",
  sword: "sord",
  eye: "i",
  eyes: "iz",
  though: "Do",
  although: "olDo",
  through: "Tru",
  enough: "inuf",
  laugh: "laf",
  give: "giv",
  given: "givn",
  gives: "givz",
  get: "get",
  gift: "gift",
  gifts: "gifts",
  girl: "gerl",
  begin: "bigin",
  together: "tugeDer",
  could: "kud",
  would: "wud",
  should: "Sud",
  christ: "krist",
  iniquity: "inikwuti",
};

/** The longest spelling that fits comes first. Small letters are sounds, S is "sh", C "ch". */
const SPELLINGS: [RegExp, string][] = [
  [/^(kn|gn|pn)/, "n"],
  [/^wr/, "r"],
  [/^ps/, "s"],
  [/^wh/, "w"],
  [/^x/, "z"],
  [/^y(?=[aeiou])/, "y"],
];
const INSIDE: [RegExp, string][] = [
  [/^(tion|sion|cion)/, "Sun"],
  [/^(cious|tious)/, "Sus"],
  [/^(cial|tial)/, "Sul"],
  [/^ture/, "Cer"],
  [/^ough(?=t)/, "o"],
  [/^aught/, "ot"],
  [/^ough/, "o"],
  [/^igh/, "i"],
  [/^tch/, "C"],
  [/^chr/, "kr"],
  [/^ch/, "C"],
  [/^sch/, "sk"],
  [/^sc(?=[eiy])/, "s"],
  [/^sh/, "S"],
  [/^ph/, "f"],
  [/^gh/, ""],
  [/^th/, "T"],
  [/^dge?/, "J"],
  [/^ck/, "k"],
  [/^qu/, "kw"],
  [/^mb$/, "m"],
  [/^mn$/, "m"],
  [/^st(?=le|en)/, "s"],
  [/^c(?=[eiy])/, "s"],
  [/^[cq]/, "k"],
  [/^g(?=[eiy])/, "J"],
  [/^x/, "ks"],
  [/^le$/, "l"],
  [/^(ee|ea|ie|ei|ey|y$)/, "i"],
  [/^(ai|ay)/, "e"],
  [/^(oo|ou|ow|ew|ue|ui|eu)/, "u"],
  [/^(oa|oe|au|aw|al(?=k|m))/, "o"],
  [/^y/, "i"],
  [/^e$/, ""],
  [/^es$/, "z"],
  [/^[a-z]/, "*"],
];

const kept = new Map<string, string>();

/** The sounds of a word, one letter each. */
export function soundOf(word: string): string {
  const known = kept.get(word) ?? SPECIAL[word];
  if (known !== undefined) return known;
  let rest = word.replace(/[^a-z]/g, "");
  let sound = "";
  for (const [spelling, says] of SPELLINGS) {
    const start = rest.match(spelling)?.[0];
    if (start === undefined) continue;
    sound = says;
    rest = rest.slice(start.length);
    break;
  }
  while (rest) {
    for (const [spelling, says] of INSIDE) {
      const start = rest.match(spelling)?.[0];
      if (start === undefined) continue;
      sound += says === "*" ? start : says;
      rest = rest.slice(start.length);
      break;
    }
  }
  sound = sound.replace(/(.)\1+/g, "$1") || word;
  kept.set(word, sound);
  return sound;
}

const VOWELS = "aeiou";
const isVowel = (sound: string) => VOWELS.includes(sound);
/** Sounds made in nearly the same place in the mouth. */
const ALIKE = new Set(
  "bp dt gk vf zs sS SC CJ JS Tf Td Tt Ts TD Df Dd Dt Dz Dv Ds mn wv gJ sJ tC zJ lr".split(" "),
);
/** Sounds people and phones often leave out or put in. */
const LIGHT: Record<string, number> = { h: 0.4, r: 0.4, d: 0.5, t: 0.5, y: 0.5, w: 0.6 };
/** Phones and accents change vowels more than anything else. */
const OTHER_VOWEL = 0.25;
const weightOf = (sound: string) => (isVowel(sound) ? 0.4 : (LIGHT[sound] ?? 0.9));

function swap(a: string, b: string, vowel = OTHER_VOWEL): number {
  if (a === b) return 0;
  if (isVowel(a) && isVowel(b)) return vowel;
  if (isVowel(a) || isVowel(b)) return 1;
  return ALIKE.has(a + b) || ALIKE.has(b + a) ? 0.35 : 1;
}

/** Starting with another sound mostly makes it another word: "word" isn't "Lord". */
const OTHER_START = 0.5;

/** How far apart two strings of sounds are. About 1 for every sound that is clearly different. */
export function soundsApart(
  a: string,
  b: string,
  { start: otherStart = OTHER_START, vowel = OTHER_VOWEL } = {},
): number {
  let row = [0];
  for (const sound of b) row.push((row[row.length - 1] ?? 0) + weightOf(sound));
  for (const one of a) {
    const next = [(row[0] ?? 0) + weightOf(one)];
    for (let j = 1; j <= b.length; j++) {
      const other = b[j - 1] ?? "";
      next[j] = Math.min(
        (row[j] ?? 0) + weightOf(one),
        (next[j - 1] ?? 0) + weightOf(other),
        (row[j - 1] ?? 0) + swap(one, other, vowel),
      );
    }
    row = next;
  }
  const start = swap(a[0] ?? "", b[0] ?? "");
  return (row[b.length] ?? 0) + (start === 1 && !isVowel(a[0] ?? "") ? otherStart : 0);
}
