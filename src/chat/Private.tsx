import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ImagePlus, Info, LoaderCircle, LockKeyhole, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import { Face } from '../Art';
import { grow, Modal } from '../shared';
import { compressPhoto } from '../images';
import { Calls } from './Calls';
import type { Room } from './room';
import './chat.css';

function dateLabel(time: number) {
  const date = new Date(time);
  return date.toDateString() === new Date().toDateString() ? 'Today' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function Private({ room, close }: { room: Room; close: () => void }) {
  const [, refresh] = useReducer(n => n + 1, 0);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [fullscreen, setFullscreen] = useState('');
  const [popup, setPopup] = useState<'info' | 'clear' | null>(null);
  const [toast, setToast] = useState('');
  const [typing, setTyping] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [covered, setCovered] = useState(false);
  const inCall = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  const lastTyping = useRef(0);
  const last = room.messages.at(-1);
  const toBottom = useCallback(() => { if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, []);

  useEffect(() => {
    let away: number | undefined;
    const leave = () => room.leave();
    const visibility = () => {
      clearTimeout(away);
      setCovered(document.hidden && !inCall.current);
      if (document.hidden && !inCall.current) away = window.setTimeout(leave, 60_000);
    };
    room.onChange = () => {
      if (room.status === 'closed') close();
      else refresh();
    };
    room.onTyping = () => {
      setTyping(true); clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setTyping(false), 2500);
    };
    room.onError = setToast;
    room.onClear = () => { setFullscreen(''); setPopup(null); setToast('Shared chat cleared.'); };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', visibility);
    room.onChange();
    return () => {
      clearTimeout(away); clearTimeout(timer.current);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', visibility);
      room.onChange = room.onClear = room.onTyping = room.onError = () => {};
    };
  }, [room, close]);
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || popup) return;
      if (fullscreen) setFullscreen(''); else room.leave();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [popup, fullscreen, room]);
  useEffect(() => {
    if (!toast) return;
    const handle = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(handle);
  }, [toast]);
  useLayoutEffect(() => { grow(field.current, 110); }, [text]);
  useLayoutEffect(() => {
    if (!scrolled || last?.sender === room.me) toBottom();
    setTyping(false);
  }, [last?.id, photo]);
  useEffect(() => {
    const observer = new ResizeObserver(() => { if (!scrolled) toBottom(); });
    observer.observe(feed.current!);
    return () => observer.disconnect();
  }, [scrolled]);

  async function attach(image?: File) {
    if (!image || busy) return;
    setBusy(true);
    try { setPhoto(await compressPhoto(image)); field.current?.focus(); }
    catch (e) { setToast((e as Error).message); }
    finally { setBusy(false); }
  }
  async function send() {
    if (busy || !text.trim() && !photo || room.status !== 'online') return;
    setBusy(true);
    try {
      await room.message(text.trim(), photo || undefined);
      setText(''); setPhoto(''); field.current?.focus();
    } catch { setToast('Couldn’t send. Check your connection and retry.'); }
    finally { setBusy(false); }
  }
  function change(value: string) {
    setText(value);
    if (room.peer && value && Date.now() - lastTyping.current > 1400) {
      lastTyping.current = Date.now();
      void room.signal({ kind: 'typing' }).catch(() => {});
    }
  }
  function callActive(value: boolean) {
    inCall.current = value;
    if (value) { setPopup(null); setFullscreen(''); }
  }
  return <main className="private">
    <header className="chat-header"><div className="chat-width">
      <button className="icon" title="Lock and leave" aria-label="Lock and leave" onClick={() => room.leave()}><ArrowLeft size={22} /></button>
      <div className="contact"><Face size={44} /><div><strong>Friend</strong><span className={room.peer ? 'online' : ''}>{room.status === 'reconnecting' ? 'Reconnecting…' : !room.peer ? 'Offline' : typing ? 'Typing…' : 'Online'}</span></div></div>
      <Calls room={room} notify={setToast} active={callActive} />
      <button className="icon" aria-label="Chat information" title="Chat information" onClick={() => setPopup('info')}><Info size={21} /></button>
    </div></header>
    <div className="chat-feed" ref={feed} onScroll={e => { const el = e.currentTarget; setScrolled(el.scrollHeight - el.scrollTop - el.clientHeight > 100); }}>
      <div className="chat-width chat-body" aria-live="polite">
        {room.messages.length > 0 ? <div className="encryption-note"><LockKeyhole size={13} />End-to-end encrypted · 24-hour history</div> :
          <div className="empty-chat"><div><Send size={39} /></div><h2>Say hello</h2><p>{room.peer ? 'Your friend is here.' : 'Your friend can catch up when they join.'}</p><span><LockKeyhole size={14} />End-to-end encrypted · 24-hour history</span></div>}
        {room.messages.map(({ id, time, sender, text, photo }, index) => <div key={id} className={'note ' + (sender === room.me ? 'mine' : '')}>
          {(!index || dateLabel(time) !== dateLabel(room.messages[index - 1].time)) && <div className="day-label">{dateLabel(time)}</div>}
          <div className="bubble">
            {photo && <button className="photo" onClick={() => setFullscreen(photo)}><img alt="Shared photo" src={photo} onLoad={() => { if (!scrolled) toBottom(); }} /></button>}
            {text && <p>{text}</p>}
            <time>{new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
          </div>
        </div>)}
      </div>
    </div>
    <div className="chat-width chat-bottom">
      {scrolled && <button className="icon jump" aria-label="Latest messages" onClick={toBottom}><ArrowDown size={19} /></button>}
      <div className="chat-composer">
        {photo && <div className="draft-photo"><img src={photo} alt="Photo preview" /><button className="icon small" aria-label="Remove photo" onClick={() => setPhoto('')}><X size={18} /></button></div>}
        <div className="chat-actions">
          <input type="file" hidden accept="image/*" ref={file} onChange={e => { void attach(e.target.files?.[0]); e.target.value = ''; }} />
          <button className="icon" aria-label="Add photo" title="Add photo" disabled={busy} onClick={() => file.current?.click()}><ImagePlus size={23} /></button>
          <textarea ref={field} aria-label="Message" value={text} readOnly={busy} rows={1} placeholder={photo ? 'Add a caption…' : 'Message…'} enterKeyHint="send" autoComplete="off" spellCheck={false} maxLength={4000} onChange={e => change(e.target.value)}
            onPaste={e => { const img = e.clipboardData.files[0]; if (img?.type.startsWith('image/')) { e.preventDefault(); void attach(img); } }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
          <button className="send" disabled={busy || room.status !== 'online'} aria-label="Send message" onClick={() => void send()}>{busy ? <LoaderCircle className="spin" /> : <ArrowUp size={23} />}</button>
        </div>
      </div>
    </div>
    {fullscreen && <div className="lightbox" onClick={() => setFullscreen('')}><button className="icon" aria-label="Close photo"><X /></button><img src={fullscreen} alt="Full size photo" /></div>}
    {popup && <Modal title={popup === 'clear' ? 'Clear shared history?' : 'Chat privacy'} close={() => setPopup(null)}>
      {popup === 'info' ? <>
        <h3 className="secure"><ShieldCheck size={21} />End-to-end encrypted</h3>
        <p>Anyone with the codeword can join if a spot is free. Only two connections can be active. Verify who’s here before sharing private details.</p>
        <p>The relay keeps up to 100 messages or 16 MB of encrypted history in memory for up to 24 hours. Restarting it clears history. Calls require both people to have this chat open.</p>
        <p>Use the back arrow or Escape to lock. Outside a call, leaving the tab for a minute locks it too.</p>
        <div className="action-row"><button className="danger-text" onClick={() => setPopup('clear')}><Trash2 size={17} />Clear chat</button><button className="primary" onClick={() => room.leave()}>Lock & leave</button></div>
      </> : <>
        <p>This deletes the relay’s history for both of you. It can’t remove downloaded photos or screenshots.</p>
        <div className="action-row"><button onClick={() => setPopup('info')}>Cancel</button><button className="danger" onClick={() => room.clear()}>Clear for both</button></div>
      </>}
    </Modal>}
    {toast && <div role="status" className="toast">{toast}</div>}
    {covered && <div className="cover"><img src="/duck.svg" alt="StudyDuck" /></div>}
  </main>;
}
