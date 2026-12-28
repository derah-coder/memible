import { useEffect, useState } from "react";
import { dayKey } from "@/lib/days";
import { exampleImpact, readImpact, type ImpactAnswer } from "@/lib/impact";

/** The owner's numbers. Nothing until the answer is there. */
export function useImpact(
  email: string | undefined,
  today: Date,
  isAsked: boolean,
  isExample: boolean,
): ImpactAnswer | undefined {
  const [impact, setImpact] = useState<ImpactAnswer | undefined>();
  const todayKey = dayKey(today);
  useEffect(() => {
    if (!email) setImpact(undefined);
    if (!email || !isAsked) return;
    let isGone = false;
    readImpact({ data: todayKey })
      .then((answer) => !isGone && setImpact(answer))
      .catch(() => undefined); // No internet: what was there before stays.
    return () => {
      isGone = true;
    };
  }, [email, isAsked, todayKey]);
  return isExample ? exampleImpact(today) : impact;
}
