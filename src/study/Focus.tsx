import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { ClockArt } from '../Art';
import { timeString } from '../shared';

export function Focus({ finish }: { finish: () => void }) {
  const [remaining, setRemaining] = useState(1500);
  const [end, setEnd] = useState(0);
  useEffect(() => {
    if (!end) return;
    const tick = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (left > 0) setRemaining(left);
      else { setEnd(0); setRemaining(1500); finish(); }
    }, 250);
    return () => clearInterval(tick);
  }, [end, finish]);
  return <div className="focus-box">
    <ClockArt />
    <div><strong>Focus timer</strong><span>{timeString(remaining)}</span></div>
    {remaining !== 1500 && <button aria-label="Reset timer" className="icon small" onClick={() => { setEnd(0); setRemaining(1500); }}><RotateCcw size={15} /></button>}
    <button className="play" onClick={() => setEnd(end ? 0 : Date.now() + remaining * 1000)} aria-label={end ? 'Pause timer' : 'Start timer'}>{end ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}</button>
  </div>;
}
