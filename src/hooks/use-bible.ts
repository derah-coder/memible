import { useEffect, useMemo, useReducer, useState } from "react";
import {
  findVerses,
  loadBook,
  referenceFor,
  tidyQuotes,
  versesOnHand,
  type BibleVerse,
} from "@/lib/bible";

/** Every verse of a chapter, once a book and chapter are chosen. */
export function useChapter(book: string | undefined, chapter: number | undefined) {
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    // Starts on the book while they are still choosing a chapter.
    if (book) loadBook(book).catch(() => undefined);
  }, [book]);
  useEffect(() => {
    setVerses([]);
    setFailed(false);
    if (!book || !chapter) return;
    let live = true;
    loadBook(book)
      .then((chapters) => {
        if (!live) return;
        const texts = chapters[chapter - 1] ?? [];
        setVerses(
          texts.flatMap((text, i) =>
            // A few verse numbers have no words in newer Bibles.
            text
              ? {
                  id: `${book}.${chapter}.${i + 1}`,
                  reference: referenceFor(book, chapter, [i + 1]),
                  text: tidyQuotes(text),
                  version: "BSB" as const,
                }
              : [],
          ),
        );
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [book, chapter, attempt]);
  return { verses, failed, retry };
}

/** The words of a known list of verses. The ones Memible suggests are there straight away. */
export function useVerses(ids: string[]) {
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  const key = ids.join(" ");
  const onHand = useMemo(() => versesOnHand(key.split(" ").filter(Boolean)), [key]);
  useEffect(() => {
    let live = true;
    setFailed(false);
    if (onHand) return;
    findVerses(key.split(" ").filter(Boolean))
      .then((found) => live && setVerses(found))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [key, onHand, attempt]);
  if (onHand) return { verses: onHand, failed: false, retry };
  const ready = verses.length > 0 && verses.map((verse) => verse.id).join(" ") === key;
  return { verses: ready ? verses : [], failed, retry };
}
