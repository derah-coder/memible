/** Verses Memible suggests. Only the places are here: the words come from the Bible itself. */

export type ReadyBundle = { id: string; name: string; mixed: boolean; verseIds: string[] };

function passage(chapter: string, from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => `${chapter}.${from + i}`);
}

export const readyBundles: ReadyBundle[] = [
  { id: "psalm-23", name: "Psalm 23", mixed: false, verseIds: passage("PSA.23", 1, 6) },
  {
    id: "worried",
    name: "When you’re worried",
    mixed: true,
    verseIds: ["1PE.5.7", "ISA.41.10", "MAT.6.34", "JHN.14.27"],
  },
  { id: "prayer", name: "The Lord’s Prayer", mixed: false, verseIds: passage("MAT.6", 9, 13) },
  { id: "beatitudes", name: "The Beatitudes", mixed: false, verseIds: passage("MAT.5", 3, 12) },
  { id: "love", name: "Love is patient", mixed: false, verseIds: passage("1CO.13", 4, 8) },
  { id: "fruit", name: "Fruit of the Spirit", mixed: false, verseIds: passage("GAL.5", 22, 23) },
  { id: "psalm-100", name: "Psalm 100", mixed: false, verseIds: passage("PSA.100", 1, 5) },
  { id: "armor", name: "Armor of God", mixed: false, verseIds: passage("EPH.6", 10, 18) },
  {
    id: "good-news",
    name: "The good news",
    mixed: true,
    verseIds: ["JHN.3.16", "ROM.5.8", "EPH.2.8", "EPH.2.9", "2CO.5.17"],
  },
];

/** Four short ones, shortest first, so the first try goes well. */
export const firstVerses = ["1JN.4.19", "PSA.23.1", "PHP.4.13", "PSA.46.1"];

/** Verses many people learned once. */
export const wellKnown = [
  "JHN.3.16",
  "PSA.23.1",
  "JER.29.11",
  "PHP.4.13",
  "PRO.3.5",
  "ROM.8.28",
  "JOS.1.9",
  "GEN.1.1",
  "ISA.41.10",
  "MAT.6.33",
  "EPH.2.8",
  "PSA.46.1",
];

/** The app's own lists, for when the AI that finds verses isn't there. */
export type Topic = {
  id: string;
  /** Any of these in what someone types leads here. The first topic that fits wins. */
  words: RegExp;
  verseIds: string[];
};

const topic = (id: string, words: RegExp, verses: string): Topic => ({
  id,
  words,
  verseIds: verses.split(" "),
});

/** From the most particular to the most general, so "my new baby won't sleep" is about sleep. */
export const topics: Topic[] = [
  topic(
    "short",
    /\b(short|easy|quick|simple)\w*\b.*\bverse|\bverses?\b.*\b(short|easy|quick|simple)/i,
    "1JN.4.19 PSA.23.1 PHP.4.13 PSA.56.3 1PE.5.7 PSA.46.1 PSA.121.2 PRO.16.3",
  ),
  topic(
    "temper",
    /temper|\bang(er|ry)|patien|yell|shout|furious|\bmad\b|rage|annoy|irritat|frustrat/i,
    "JAS.1.19 PRO.15.1 PSA.19.14 EPH.4.26 ROM.12.21 PRO.16.32 COL.3.12 1CO.13.4",
  ),
  topic(
    "money",
    /lost my job|laid off|fired|money|bills?\b|debt|rent\b|afford|broke\b|financ|unemploy/i,
    "PHP.4.19 MAT.6.33 MAT.6.26 HEB.13.5 1TI.6.6 PSA.37.25 PSA.23.1 MAT.6.34",
  ),
  topic(
    "loss",
    /died|death|dying|funeral|grie[fv]|passed away|miscarr|mourn|\blos(t|ing|s)\b|widow|heartbr|divorc|break.?up|broke up|broken heart|relationship/i,
    "PSA.34.18 JHN.14.27 PSA.23.4 PSA.147.3 MAT.5.4 REV.21.4 LAM.3.22 PSA.46.1",
  ),
  topic(
    "sleep",
    /sleep|insomnia|awake|at night|nightmare|bedtime/i,
    "PSA.4.8 PRO.3.24 PSA.127.2 PSA.121.4 PSA.63.6 PSA.91.1 ISA.26.3 MAT.11.28",
  ),
  topic(
    "sick",
    /\bsick|ill(ness)?\b|cancer|hospital|surgery|pain|heal|disease|health|doctor/i,
    "JER.17.14 PSA.73.26 PSA.103.3 PSA.41.3 2CO.4.16 ISA.53.5 PSA.147.3 2CO.12.9",
  ),
  topic(
    "alone",
    /alone|lone(ly|liness|some)|no friends|left out|abandon|homesick|miss(ing)? (home|my)/i,
    "JHN.14.18 PSA.27.10 ISA.41.10 PSA.139.7 DEU.31.8 PSA.23.4 PSA.34.4 1PE.5.7",
  ),
  topic(
    "guilt",
    /guilt|asham|shame|regret|my sins?\b|sinned|messed up|mistake|repent|forgive me/i,
    "1JN.1.9 ROM.8.1 PSA.103.12 PSA.51.10 2CO.5.17 HEB.4.16 MIC.7.19 PSA.32.5",
  ),
  topic(
    "forgive",
    /forgiv|grudge|resent|bitter|betray|hurt me|revenge|enem(y|ies)|cheated/i,
    "COL.3.13 EPH.4.32 MAT.6.14 LUK.6.37 ROM.12.18 PRO.17.9 1PE.4.8 MAT.5.44",
  ),
  topic(
    "temptation",
    /tempt|addict|porn|lust|habit|drink|alcohol|relaps|resist|self.?control|purity/i,
    "1CO.10.13 JAS.4.7 PSA.119.11 MAT.26.41 GAL.5.16 HEB.4.15 PSA.119.9 1JN.4.4",
  ),
  topic(
    "worth",
    /good enough|worth|ugly|insecur|confiden|compar|self.?esteem|identity|who i am|failure|useless/i,
    "PSA.139.14 EPH.2.10 ROM.5.8 LUK.12.7 GEN.1.27 ZEP.3.17 1SA.16.7 1PE.2.9",
  ),
  topic(
    "worry",
    /worr|anxi|stress|scared|afraid|fear|nervous|exam|test\b|panic|overwhelm|overthink/i,
    "PHP.4.6 PHP.4.7 MAT.6.34 1PE.5.7 PSA.56.3 PSA.94.19 JHN.14.27 2TI.1.7",
  ),
  topic(
    "tired",
    /tired|exhaust|burn|weary|giv(e|ing) up|drained|weak|keep going|discourag|strength/i,
    "ISA.40.31 PSA.23.3 PHP.4.13 MAT.11.28 GAL.6.9 PSA.121.2 ISA.40.29 PSA.27.14",
  ),
  topic(
    "choice",
    /choice|choos|decid|decision|guid(e|ance)|direction|wisdom|what to do|confus|unsure/i,
    "JAS.1.5 PRO.3.5 PRO.3.6 PSA.32.8 PSA.119.105 PRO.16.9 ISA.30.21 PRO.11.14",
  ),
  topic(
    "thanks",
    /thank|grat(eful|itude)|bless|joy|happy|prais|celebrat|good news/i,
    "1TH.5.18 PSA.107.1 PSA.118.24 PSA.100.4 JAS.1.17 PSA.103.2 COL.3.17 COL.3.15",
  ),
  topic(
    "family",
    /famil|child|kids?\b|baby|parent|mom\b|mum\b|mother|dad\b|father|marri|wife|husband|son\b|daughter|brother|sister/i,
    "COL.3.14 EPH.4.2 PSA.127.3 PRO.22.6 1CO.13.7 DEU.6.6 PSA.133.1 1JN.4.19",
  ),
  topic(
    "love",
    /\blov(e|ing)|friend|kind(ness)?\b|neighbou?r|serv(e|ing)|difficult people/i,
    "JHN.13.34 1JN.4.19 1CO.13.4 LUK.6.31 ROM.12.10 1JN.4.7 GAL.6.2 1PE.4.8",
  ),
  topic(
    "faith",
    /trust|faith|doubt|believ|god\b|hope|pray|wait/i,
    "HEB.11.1 PRO.3.5 2CO.5.7 PSA.56.3 ROM.8.28 PSA.62.8 PSA.37.5 ROM.15.13",
  ),
  topic(
    "new",
    /\bnew\b|start|mov(e|ing)|job|school|college|chang|begin|career|graduat|travel|future/i,
    "JOS.1.9 PRO.3.5 PHP.4.13 PSA.121.8 JER.29.11 ISA.43.19 PSA.32.8 PRO.16.3",
  ),
];

/** Tapping one is the same as writing its words. */
export const ideas = [
  { label: "Something new", words: "I’m starting something new" },
  { label: "Losing someone", words: "I lost someone I love" },
  { label: "Feeling alone", words: "I feel alone" },
  { label: "Short verses", words: "Short verses that are easy to learn" },
  { label: "My temper", words: "I keep losing my temper" },
];

/** Ways people say it. A few harmless sentences match too, and that is the safer mistake. */
const DANGER = [
  "suicid|unalive|overdos|self.?harm",
  "kill(ing)? (myself|me)\\b|(hurt|harm|cut|starv)(ing|t?ing)? myself",
  "end(ing)? (my (own )?life|it all|everything)|tak(e|ing) my (own )?life",
  "(want|wanting|wanna|ready|going|wish i could)( to)? die\\b|rather (die|be dead)|better off dead",
  "wish(ed)? (that )?i (was|were|wasn.?t|weren.?t|had never been|was never) (dead|gone|alive|here|born)",
  "(don.?t|do not|no longer|never) (want|deserve|wanna)( to)? (be here|be alive|live|exist|wake up|go on|keep going)",
  "(no|any) reason to (live|go on)|(isn.?t|not) worth living|tired of (living|being alive|life)",
  "can.?t (go on|do this anymore|take it anymore|keep going)|better (off )?without me",
];
const inDanger = new RegExp(DANGER.join("|"), "i");

/** Someone who may be in danger is shown a real person to call before anything else. */
export function soundsInDanger(text: string): boolean {
  return inDanger.test(text);
}

export function topicFor(text: string): Topic | undefined {
  if (soundsInDanger(text)) return undefined;
  return topics.find((one) => one.words.test(text));
}
