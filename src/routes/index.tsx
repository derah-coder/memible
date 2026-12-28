import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Splash, Sun, Tally } from '@/components/memible-art';
import { dayKey, shiftDays, type Verse } from '@/lib/verses';
import { agoLabel, dateLabel, dueVerses, levels, nextReview, suggestedLevel, type Level } from '@/lib/schedule';
import { loadProgress, saveProgress, type Progress } from '@/lib/progress';

type Search = { days?: number; view?: string; card?: string; level?: string };
export const Route = createFileRoute('/')({
  validateSearch: (raw: Record<string, unknown>): Search => ({
    ...(Number.isFinite(Number(raw['days'])) && raw['days'] !== undefined ? { days: Math.trunc(Number(raw['days'])) } : {}),
    ...(typeof raw['view'] === 'string' ? { view: raw['view'] } : {}),
    ...(typeof raw['card'] === 'string' ? { card: raw['card'] } : {}),
    ...(typeof raw['level'] === 'string' ? { level: raw['level'] } : {}),
  }),
  head: () => ({ meta: [
    { title: 'Memible — Today’s cards' },
    { name: 'description', content: 'Memorize Bible verses a little at a time. Say today’s cards, with just the help you need.' },
    { property: 'og:title', content: 'Memible — Verses that come back to you' },
    { property: 'og:description', content: 'A gentle, daily way to remember Bible verses.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Index,
});
const actionLabels: Record<Level, string> = { Read: 'Read it out loud', Gaps: 'Say it with gaps', Letters: 'Say it with first letters', Memory: 'Say it from memory' };
function LevelPicker({ value, suggested, onChange }: { value: Level; suggested: Level; onChange: (level: Level) => void }) {
  return <div className="levels" aria-label="Level of help">{levels.map(level => <button key={level} className={`level ${value === level ? 'selected' : ''}`} onClick={() => onChange(level)} aria-pressed={value === level} aria-label={level}>{suggested === level && <span className="suggestion" aria-hidden="true" />}{level}</button>)}</div>;
}
function ComingBack({ verses, today }: { verses: Verse[]; today: Date }) {
  const upcoming = [...verses].filter(v => v.due > dayKey(today)).sort((a,b) => a.due.localeCompare(b.due)).slice(0,3);
  return <section className="coming"><h2>Coming back</h2><div className="coming-list">{upcoming.map(v => <div className="coming-row" key={v.id}><span>{v.reference}</span><small>{dateLabel(v.due, today)}</small></div>)}</div></section>;
}
function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [splash, setSplash] = useState(true);
  const [checked, setChecked] = useState(false);
  const [missed, setMissed] = useState(false);
  const [session, setSession] = useState<{ ids: string[]; index: number } | null>(null);
  const [toast, setToast] = useState('');
  const today = shiftDays(new Date(), Math.max(-36500, Math.min(36500, search.days ?? 0)));
  const todayKey = dayKey(today);
  useEffect(() => { const data = loadProgress(new Date()); setProgress(data); saveProgress(data); }, []);
  useEffect(() => { if (!splash) return; const timer = setTimeout(() => setSplash(false), 2000); return () => clearTimeout(timer); }, [splash]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 2600); return () => clearTimeout(timer); }, [toast]);
  const changeSearch = (patch: Search) => navigate({ to: '/', search: prev => ({ ...prev, ...patch }), replace: true });
  const comingSoon = () => setToast('Coming soon');
  const nav = <div className="nav-actions"><button className="my-verses" onClick={comingSoon}>My verses</button><button className="add" onClick={comingSoon} aria-label="Add a verse"><Plus size={25} strokeWidth={2.4} /></button></div>;
  if (splash || !progress) return <main className="phone"><Splash onDone={() => setSplash(false)} /></main>;
  const due = dueVerses(progress.verses, today);
  const front = due.find(v => v.id === search.card) ?? due[0];
  const active = search.view === 'practice' ? progress.verses.find(v => v.id === search.card && v.due <= todayKey) ?? front : front;
  const selected: Level = levels.find(l => l === search.level) ?? suggestedLevel(active?.said ?? 0);
  const start = () => {
    if (!front) return;
    const ids = [front.id, ...due.filter(v => v.id !== front.id).map(v => v.id)];
    setSession({ ids, index: 0 }); setChecked(false); setMissed(false);
    changeSearch({ view: 'practice', card: front.id, level: selected });
  };
  const finishCard = () => {
    if (!active) return;
    const review = nextReview(active, missed, today);
    const updated: Progress = { ...progress, verses: progress.verses.map(v => v.id === active.id ? { ...v, ...review, said: v.said + 1, lastSaid: todayKey } : v), wordsByDay: { ...progress.wordsByDay, [todayKey]: (progress.wordsByDay[todayKey] ?? 0) + active.text.split(' ').length } };
    setProgress(updated);
    if (!saveProgress(updated)) setToast('Progress cannot be saved on this device');
    const remaining = dueVerses(updated.verses, today);
    const nextId = session?.ids[(session.index ?? 0) + 1];
    const next = remaining.find(v => v.id === nextId) ?? remaining[0];
    setChecked(false); setMissed(false);
    if (next) {
      setSession(session ? { ...session, index: session.index + 1 } : { ids: remaining.map(v => v.id), index: 0 });
      changeSearch({ view: 'practice', card: next.id, level: suggestedLevel(next.said) });
    } else { setSession(null); changeSearch({ view: 'home', card: '', level: '' }); }
  };
  let content;
  if (!front) {
    const upcoming = [...progress.verses].sort((a,b) => a.due.localeCompare(b.due))[0];
    const wordCount = progress.wordsByDay[todayKey] ?? 0;
    const spokenWords = progress.verses.filter(v => v.lastSaid === todayKey && v.due > todayKey).flatMap(v => v.text.split(' '));
    content = <div className="all-done"><header className="topbar">{nav}</header><div className="done-sun"><Sun words={Array.from({ length: wordCount }, (_, i) => spokenWords[i % Math.max(1, spokenWords.length)] ?? 'word')} full checked /></div><h1 className="done-title">All done for today</h1><p className="see-you">See you {upcoming ? dateLabel(upcoming.due, today) : 'tomorrow'}</p><ComingBack verses={progress.verses} today={today} /></div>;
  } else if (search.view === 'practice' && active) {
    const words = active.text.split(' ');
    const review = nextReview(active, missed, today);
    const remainingCount = due.length;
    const total = session?.ids.length ?? due.length;
    const position = (session?.index ?? 0) + 1;
    content = <div className={`practice ${checked ? 'checked' : ''}`}><header className="practice-top"><button className="close" aria-label="Back to today's cards" onClick={() => { setChecked(false); setMissed(false); changeSearch({ view: 'home' }); }}><X size={24} /></button><span>{position} of {total}</span></header><h1>{active.reference}</h1>{checked ? <p className="all-words">All {words.length} words</p> : <LevelPicker value={selected} suggested={suggestedLevel(active.said)} onChange={level => changeSearch({ level })} />}
      <div className="word-area" aria-label={checked || selected === 'Read' ? active.text : `Verse with ${selected.toLowerCase()} help`}>
        {words.map((word, i) => {
          const hide = !checked && (selected === 'Memory' || selected === 'Gaps' && i % 4 === 2);
          return hide ? <span className="word-box" key={i} style={{ width: `${Math.max(13, word.length * 13)}px` }} aria-label="Hidden word" /> : <span className="word-visible" key={i}>{!checked && selected === 'Letters' ? word.charAt(0) + (/[.,;?!]$/.test(word) ? word.slice(-1) : '') : word}</span>;
        })}
      </div>
      <div className="practice-bottom"><button className="sun-button" disabled={checked} aria-label={checked ? 'Verse revealed' : selected === 'Read' ? 'Done' : 'Show it'} onClick={() => setChecked(true)}><Sun words={words} checked={checked} />{!checked && <span className="sun-label">{selected === 'Read' ? <Check size={23} /> : null}{selected === 'Read' ? 'Done' : 'Show it'}</span>}</button>
        <div className="bottom-panel">{Array.from({ length: Math.min(3, Math.max(0, remainingCount - 1)) }, (_, i) => <div key={i} className={`panel-edge ${i === 1 ? 'second' : i === 2 ? 'third' : ''}`} />)}<div className="panel-content">{checked ? <><p className="question">Did you get every word?</p><p className="return-date" aria-live="polite">Back {review.due && dateLabel(review.due, today) === 'tomorrow' ? 'tomorrow' : `on ${dateLabel(review.due, today)}`}</p><button className="gold-button" onClick={finishCard}>{remainingCount === 1 ? 'Finish' : 'Next card'}</button><button className="missed-button" onClick={() => setMissed(!missed)}>{missed ? 'I knew it' : 'I missed a word'}</button></> : <button className="type-button" onClick={comingSoon}>Type it instead</button>}</div></div>
      </div></div>;
  } else {
    const behind = due.filter(v => v.id !== front.id).reverse();
    content = <div className="home"><header className="topbar"><h1>Today’s cards</h1>{nav}</header><section className="card-stack" aria-label="Today's due verses">{behind.map(v => <button key={v.id} className="back-card" onClick={() => changeSearch({ card: v.id, level: suggestedLevel(v.said) })} aria-label={`Practice ${v.reference}`}><span className="back-reference"><span className="due-dot" />{v.reference}</span><small>{agoLabel(v.lastSaid, today)}</small></button>)}<article className="front-card"><div className="card-history"><span className="said-count"><Tally count={front.said} />Said {front.said} {front.said === 1 ? 'time' : 'times'}</span><span>{agoLabel(front.lastSaid, today)}</span></div><h2>{front.reference}</h2><div className="mini-words" aria-hidden="true">{front.text.split(' ').map((word,i) => <span key={i} style={{ width: `${Math.max(10,word.length * 5)}px` }} />)}</div><LevelPicker value={selected} suggested={suggestedLevel(front.said)} onChange={level => changeSearch({ level })} /><button className="gold-button" onClick={start}>{actionLabels[selected]}</button></article></section><ComingBack verses={progress.verses} today={today} /></div>;
  }
  return <main className="phone">{content}{toast && <div role="status" className="toast">{toast}</div>}</main>;
}
