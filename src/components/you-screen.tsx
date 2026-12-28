import { BookOpen, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { RisingSun } from "./memible-art";
import { TabTop } from "./ui-kit";
import { countVerses } from "@/lib/backup";
import { wordsSaid, type Progress } from "@/lib/plan";
import { isByHeart } from "@/lib/schedule";
import { playSound, setSounds, soundsOn } from "@/lib/sounds";

/** How far they have come, and the few things that can be set. */
export function YouScreen(props: {
  progress: Progress;
  today: Date;
  /** The row about the backup, once that is set up. */
  backup: ReactNode;
}) {
  const { progress, today, backup } = props;
  const heart = progress.verses.filter(isByHeart);
  const figures: [count: number, label: string][] = [
    [countVerses(progress), "verses"],
    [countVerses({ ...progress, verses: heart }), "by heart"],
    [wordsSaid(progress, today).words, "words today"],
  ];
  return (
    <div className="you-screen">
      <TabTop title="You" />
      <RisingSun />
      <dl className="you-card">
        {figures.map(([count, label]) => (
          <div key={label}>
            <dt>{count === 1 ? label.replace(/s\b/, "") : label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <div className="rows">
        {backup}
        <SoundRow />
        <div className="row">
          <RowText Icon={BookOpen} title="Bible" hint="Berean Standard, read by Barry Hays" />
        </div>
      </div>
    </div>
  );
}

/** The round icon, the name of the row and a line about it. */
export function RowText(props: { Icon: LucideIcon; title: string; hint: string }) {
  const { Icon, title, hint } = props;
  return (
    <>
      <span className="row-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={2.4} />
      </span>
      <span className="row-text">
        <strong>{title}</strong>
        <span>{hint}</span>
      </span>
    </>
  );
}

/** The little sounds for getting something right. */
function SoundRow() {
  const [on, setOn] = useState(soundsOn);
  const change = () => {
    setSounds(!on);
    setOn(!on);
    if (!on) playSound("right");
  };
  return (
    <button type="button" className="row" role="switch" aria-checked={on} onClick={change}>
      <RowText
        Icon={on ? Volume2 : VolumeX}
        title="Sounds"
        hint={on ? "When you get it right" : "Off"}
      />
      <span className="switch" aria-hidden="true" />
    </button>
  );
}
