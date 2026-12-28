export function Sun({ words, full = false, checked = false }: { words: string[]; full?: boolean; checked?: boolean }) {
  const count = Math.max(1, words.length);
  const cx = 175, cy = full ? 175 : checked ? 168 : 180, radius = 105;
  return <svg className="sun-art" viewBox={full ? '0 0 350 350' : '0 0 350 180'} aria-hidden="true">
    {words.map((word, i) => {
      const angle = full ? (i / count) * Math.PI * 2 : Math.PI + (i / Math.max(1, count - 1)) * Math.PI;
      const length = 10 + Math.min(19, word.replace(/[^a-z]/gi, '').length * 2);
      const inner = radius + 18;
      return <line key={i} x1={cx + Math.cos(angle) * inner} y1={cy + Math.sin(angle) * inner} x2={cx + Math.cos(angle) * (inner + length)} y2={cy + Math.sin(angle) * (inner + length)} className={checked || full ? 'ray-after' : 'ray-before'} strokeWidth={full && count > 80 ? 4 : 8} strokeLinecap="round" />;
    })}
    {full ? <circle cx={cx} cy={cy} r={radius} className="sun-fill" /> : <path d={`M${cx-radius} 180 V${cy} A105 105 0 0 1 ${cx+radius} ${cy} V180 Z`} className="sun-fill" />}
    {(checked || full) && <path d={full ? 'M155 174 l17 17 29 -30' : 'M160 125 l14 14 24 -26'} className="sun-tick" />}
  </svg>;
}
export function Splash({ onDone }: { onDone: () => void }) {
  return <button className="splash" onClick={onDone} aria-label="Open Memible">
    <svg viewBox="0 0 390 844" preserveAspectRatio="none" aria-hidden="true">
      <g fill="#f4bd45" className="splash-sun">
        <rect x="345" y="444" width="27" height="16" rx="8" transform="rotate(-158 195 452)" />
        <rect x="345" y="444" width="42" height="16" rx="8" transform="rotate(-138.6 195 452)" />
        <rect x="345" y="444" width="52" height="16" rx="8" transform="rotate(-119.1 195 452)" />
        <rect x="345" y="444" width="42" height="16" rx="8" transform="rotate(-99.7 195 452)" />
        <rect x="345" y="444" width="42" height="16" rx="8" transform="rotate(-80.3 195 452)" />
        <rect x="345" y="444" width="32" height="16" rx="8" transform="rotate(-60.9 195 452)" />
        <rect x="345" y="444" width="32" height="16" rx="8" transform="rotate(-41.4 195 452)" />
        <rect x="345" y="444" width="47" height="16" rx="8" transform="rotate(-22 195 452)" />
        <circle cx="195" cy="452" r="128" />
      </g>
      <path d="M0 480C48 438 146 438 195 490C244 438 342 438 390 480V844H0Z" fill="#fbf8f1" />
      <path d="M0 498C48 456 146 456 195 506C244 456 342 456 390 498V844H0Z" fill="#1d3461" />
    </svg>
    <div className="splash-name"><div className="wordmark">Mem<span className="logo-i">i</span>ble</div><p className="tagline">Verses that come back to you</p></div>
  </button>;
}
export function Tally({ count }: { count: number }) {
  return <svg className="tally" viewBox="0 0 36 26" aria-hidden="true">{Array.from({ length: Math.min(4, count) }, (_, i) => <path key={i} d={`M${5 + i * 7} 4v18`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />)}{count >= 5 && <path d="M2 18L32 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />}</svg>;
}
