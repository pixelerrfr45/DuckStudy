import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Bookmark, BookOpen, Calculator, Check, ChevronDown, CircleHelp, Copy, GraduationCap, Keyboard, Lightbulb, LoaderCircle, Menu, MessageCircle, PanelLeft, Paperclip, PencilLine, Plus, Search, Settings, Trash2, X, type LucideIcon } from 'lucide-react';
import { cards, Face, Flame } from '../Art';
import { grow, Modal } from '../shared';
import { extractNotes } from '../images';
import { tryLogin, type Room } from '../chat/room';
import { modes, respond, starters, topics, type Mode, type Thread } from './lessons';
import { Focus } from './Focus';

const colorOptions = ['#c7b6fa', '#93ceff', '#99dfc3', '#ffb9a3', '#ffdc64'];
const modeIcons: LucideIcon[] = [GraduationCap, Calculator, PencilLine, BookOpen];
const prompts = ['Ask a question or paste your homework...', 'Try 3x + 5 = 20 or 12 × (8 + 4)...', 'Paste a paragraph to check your writing...', 'Enter a topic or type “quiz me”...'];
type Panel = 'search' | 'saved' | 'settings' | 'help' | 'streak' | 'delete' | 'clear' | 'topics' | null;
const titles = { search: 'Search chats', saved: 'Saved chats', settings: 'Settings', help: 'Help & tips', streak: 'Study streak', delete: 'Delete this chat?', clear: 'Clear study history?', topics: 'Choose a topic' };

function restore<T,>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('studyduck-' + key) || 'null') ?? fallback; }
  catch { return fallback; }
}
function store(key: string, value: unknown) {
  try { localStorage.setItem('studyduck-' + key, JSON.stringify(value)); } catch { /* Private browsing */ }
}
function daily() {
  const now = new Date();
  const day = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  const last = restore('visits', { day: 0, count: 0 });
  const count = day === last.day ? last.count : day === last.day + 1 ? last.count + 1 : 1;
  store('visits', { day, count });
  return count;
}

export function Home({ openRoom }: { openRoom: (room: Room) => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [search, setSearch] = useState('');
  const [name, setName] = useState(() => restore('name', 'Student'));
  const [color, setColor] = useState(() => restore('color', colorOptions[0]));
  const [streak] = useState(daily);
  const [mode, setMode] = useState<Mode>(modes[0]);
  const [popup, setPopup] = useState<'mode' | 'math' | null>(null);
  const [text, setText] = useState('');
  const [steps, setSteps] = useState(() => restore('steps', true));
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState('');
  const [history, setHistory] = useState<Thread[]>(() => restore('history', []));
  const [current, setCurrent] = useState<Thread | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const modeWrap = useRef<HTMLDivElement>(null);
  const mathWrap = useRef<HTMLDivElement>(null);
  const focusFinish = useCallback(() => setToast('Focus session complete. Take a five-minute break!'), []);
  const ModeIcon = modeIcons[modes.indexOf(mode)];
  const examples = starters.filter(s => !history.some(t => t.id === s.id));
  const results = (panel === 'saved' ? history.filter(t => t.saved) : [...history, ...examples]).filter(t =>
    !search || [t.title, ...t.entries.flatMap(e => [e.question, e.answer])].join(' ').toLowerCase().includes(search.toLowerCase()));

  useEffect(() => { store('history', history); }, [history]);
  useEffect(() => { store('steps', steps); }, [steps]);
  useEffect(() => { store('name', name); store('color', color); }, [name, color]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4300);
    return () => clearTimeout(timer);
  }, [toast]);
  useLayoutEffect(() => grow(field.current, 154), [text, current]);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [current]);

  function select(thread: Thread | null) {
    if (busy) return;
    setCurrent(thread); setPanel(null); setMobile(false); setText(''); setMode(modes[0]); setPopup(null);
    if (!thread && window.innerWidth > 760) field.current?.focus();
  }
  function update(thread: Thread) {
    setCurrent(thread);
    setHistory(list => [thread, ...list.filter(t => t.id !== thread.id)].slice(0, 40));
  }
  function open(panel: Panel) {
    setPanel(panel); setSearch(''); setPopup(null); setMobile(false);
  }
  useEffect(() => {
    function clickOutside(e: PointerEvent) {
      if (!modeWrap.current?.contains(e.target as Node) && !mathWrap.current?.contains(e.target as Node)) setPopup(null);
    }
    function shortcuts(e: KeyboardEvent) {
      if (e.key === 'Escape') { setPopup(null); setMobile(false); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !panel) {
        e.preventDefault(); select(null);
      }
    }
    document.addEventListener('pointerdown', clickOutside);
    document.addEventListener('keydown', shortcuts);
    return () => {
      document.removeEventListener('pointerdown', clickOutside);
      document.removeEventListener('keydown', shortcuts);
    };
  });

  async function submit(input = text, selected = mode) {
    const question = input.trim();
    if (!question || busy) { if (!question) field.current?.focus(); return; }
    setPopup(null); setText('');
    // Single words are checked privately before they can enter local study history.
    if (/^\S{6,96}$/u.test(question)) {
      setBusy('Thinking…');
      try {
        const room = await tryLogin(question);
        if (room) { openRoom(room); return; }
      } catch (err) { setToast((err as Error).message); return; }
      finally { setBusy(''); }
    }
    const entry = respond(question, selected, steps, current?.entries.at(-1));
    const thread = current ?? { id: crypto.randomUUID?.() ?? `study-${Date.now()}`, title: question.replace(/\s+/g, ' ').slice(0, 64), entries: [], saved: false };
    update({ ...thread, entries: [...thread.entries, entry].slice(-30) });
  }
  function shortcut(index: number) {
    if (busy) return;
    if (index === 1) { setMode(modes[0]); open('topics'); return; }
    if (index === 3) { setMode(modes[3]); void submit('Quiz me', modes[3]); return; }
    setMode(index === 0 ? modes[1] : modes[2]);
    field.current?.focus();
  }
  async function attach(attachment?: File) {
    if (!attachment) return;
    setBusy('Reading notes…');
    try {
      const notes = await extractNotes(attachment);
      if (!notes) throw Error('No text found. Try a clearer photo of printed text.');
      setText(t => [t, notes].filter(Boolean).join('\n').slice(0, 6000));
      setToast('Text added. Check it before sending.');
    } catch (e) { setToast((e as Error).message || 'Couldn’t read this file.'); }
    finally { setBusy(''); }
  }
  function insert(char: string) {
    const el = field.current!;
    const cursor = el.selectionStart;
    setText(text.slice(0, cursor) + char + text.slice(el.selectionEnd));
    el.focus();
    requestAnimationFrame(() => el.setSelectionRange(cursor + char.length, cursor + char.length));
  }
  function threadRow(t: Thread) {
    return <button key={t.id} className={`thread-row ${current?.id === t.id ? 'chosen' : ''}`} onClick={() => select(t)}>
      {t.saved ? <Bookmark size={17} /> : <MessageCircle size={17} />}<span>{t.title}</span>
    </button>;
  }

  const composer = <div className="composer">
    <textarea rows={1} ref={field} aria-label="Ask StudyDuck" placeholder={busy || prompts[modes.indexOf(mode)]}
      value={text} maxLength={6000} readOnly={!!busy} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="send"
      onChange={e => setText(e.target.value)} onKeyDown={e => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); }
      }} />
    <div className="composer-actions">
      <input hidden type="file" accept="image/*,.txt,.md" ref={file} onChange={e => { void attach(e.target.files?.[0]); e.target.value = ''; }} />
      <button className="icon attach" disabled={!!busy} title="Read text from a worksheet photo or notes file" aria-label="Attach notes or worksheet" onClick={() => file.current?.click()}><Paperclip size={21} /></button>
      <button className="steps" aria-pressed={steps} onClick={() => setSteps(!steps)} title="Include worked steps and examples"><Lightbulb size={17} fill={steps ? '#ffdf69' : 'none'} />Step by step</button>
      <div className="math-wrap" ref={mathWrap}>
        <button className="icon keyboard" aria-label="Math keyboard" title="Math keyboard" onClick={() => setPopup(popup === 'math' ? null : 'math')}><Keyboard size={23} /></button>
        {popup === 'math' && <div className="popover math-menu">{['+', '−', '×', '÷', '(', ')', 'x', '=', '^', '√', '.', '%'].map(c => <button key={c} onClick={() => insert(c)}>{c}</button>)}</div>}
      </div>
      <button className="send" aria-label="Send question" disabled={!!busy} onClick={() => void submit()}>{busy ? <LoaderCircle className="spin" /> : <ArrowUp size={23} strokeWidth={2.4} />}</button>
    </div>
  </div>;

  return <div className={`app-shell ${collapsed ? 'collapsed' : ''} ${mobile ? 'drawer' : ''}`}>
    {mobile && <button className="scrim" aria-label="Dismiss sidebar" onClick={() => setMobile(false)} />}
    <aside className="sidebar">
      <div className="side-head">
        <button className="brand" onClick={() => select(null)}><img src="/duck.svg" alt="" />StudyDuck</button>
        <button className="icon collapse" aria-label="Close sidebar" onClick={() => { if (window.innerWidth <= 800) setMobile(false); else setCollapsed(true); }}><PanelLeft size={19} /></button>
      </div>
      <nav>
        <button className="new" onClick={() => select(null)}><Plus size={21} />New chat<kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd></button>
        <button onClick={() => open('search')}><Search size={20} />Search chats</button>
        <button onClick={() => open('saved')}><Bookmark size={20} />Saved</button>
      </nav>
      <div className="threads">
        {!!history.length && <><h3>Recent chats</h3>{history.map(threadRow)}</>}
        {!!examples.length && <><h3>Starter chats</h3>{examples.map(threadRow)}</>}
      </div>
      <div className="side-foot">
        <Focus finish={focusFinish} />
        <div className="side-bottom"><button onClick={() => open('settings')}><Settings size={19} />Settings</button><button aria-label="Help and tips" title="Help and tips" className="icon" onClick={() => open('help')}><CircleHelp size={20} /></button></div>
      </div>
    </aside>
    <main className={`study ${current ? 'conversation' : ''}`}>
      <header className="topbar">
        <button className="icon reopen" aria-label="Open sidebar" onClick={() => { if (window.innerWidth <= 800) setMobile(true); else setCollapsed(false); }}><Menu size={22} /></button>
        <div className="mode-wrap" ref={modeWrap}>
          <button className="mode" onClick={() => setPopup(popup === 'mode' ? null : 'mode')} aria-expanded={popup === 'mode'}><ModeIcon size={21} />{mode}<ChevronDown size={16} /></button>
          {popup === 'mode' && <div className="popover mode-menu">{modes.map((item, index) => {
            const Icon = modeIcons[index];
            return <button key={item} onClick={() => { setMode(item); setPopup(null); field.current?.focus(); }}><Icon size={18} />{item}{item === mode && <Check size={16} />}</button>;
          })}</div>}
        </div>
        <div className="top-right">
          {current ? <>
            <button className={`icon ${current.saved ? 'saved' : ''}`} aria-label={current.saved ? 'Unsave chat' : 'Save chat'} onClick={() => update({ ...current, saved: !current.saved })}><Bookmark fill={current.saved ? '#ffda56' : 'none'} size={21} /></button>
            <button className="icon" aria-label="Delete chat" onClick={() => open('delete')}><Trash2 size={19} /></button>
            <button className="icon" aria-label="Start new chat" onClick={() => select(null)}><Plus size={23} /></button>
          </> : <>
            <button className="streak" onClick={() => open('streak')}><Flame />{streak}<span>day streak</span></button>
            <button className="profile" aria-label="Edit profile" onClick={() => open('settings')}><Face color={color} /></button>
          </>}
        </div>
      </header>
      {!current ? <div className="stage">
        <div className="hero">
          <img src="/reader.svg" className="reader" alt="A duck reading a book" />
          <h1>What are we learning <span>today?<svg viewBox="0 0 145 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 10Q67 -1 141 8" fill="none" stroke="#ffd54c" strokeWidth="6.5" strokeLinecap="round" /></svg></span></h1>
          {composer}
          <div className="suggestions">{cards.map(({ name, color, art }, i) => <button key={name} className={'card ' + color} onClick={() => shortcut(i)}>{art}<ArrowUpRight size={17} className="corner" /><span>{name}</span></button>)}</div>
        </div>
      </div> : <>
        <div className="transcript" ref={transcript}>
          <div className="study-entries">{current.entries.map(({ question, answer }, index) => <div className="exchange" key={index}>
            <div className="question">{question}</div>
            <div className="answer"><img src="/duck.svg" alt="StudyDuck" /><div><strong>StudyDuck</strong><p>{answer}</p>
              <button aria-label="Copy answer" className="icon small" onClick={async () => {
                try { await navigator.clipboard.writeText(answer); setToast('Answer copied'); } catch { setToast('Select the text to copy it.'); }
              }}><Copy size={16} /></button></div></div>
          </div>)}</div>
        </div>
        <div className="fixed-prompt">{composer}</div>
      </>}
      <footer>StudyDuck can make mistakes. Double-check important answers.</footer>
    </main>
    {toast && <div className="toast" role="status">{toast}</div>}
    {panel && <Modal title={titles[panel]} close={() => setPanel(null)}>
      {(panel === 'search' || panel === 'saved') && <>
        <input className="line-input" placeholder="Search questions and answers" aria-label="Search questions and answers" autoFocus value={search} onChange={e => setSearch(e.target.value)} />
        <div className="results">{results.map(threadRow)}{!results.length && <p>{panel === 'saved' && !search ? 'Use the bookmark at the top of a chat to save it here.' : 'No matching chats.'}</p>}</div>
      </>}
      {panel === 'topics' && <div className="topic-list">{topics.map(([title]) => <button key={title} onClick={() => { open(null); void submit('Explain: ' + title, modes[0]); }}>{title}<ArrowUpRight size={17} /></button>)}</div>}
      {panel === 'settings' && <>
        <div className="profile-editor"><Face color={color} size={52} /><input className="line-input" value={name} placeholder="Student" aria-label="Profile name" maxLength={28} onChange={e => setName(e.target.value)} /></div>
        <div className="colors">{colorOptions.map((c, i) => <button key={c} aria-label={['Lavender', 'Blue', 'Mint', 'Peach', 'Yellow'][i]} style={{ background: c }} onClick={() => setColor(c)}>{color === c && <Check size={17} />}</button>)}</div>
        <label className="check"><input type="checkbox" checked={steps} onChange={() => setSteps(!steps)} />Include steps and examples</label>
        <p>Your study profile, saved chats and history stay in this browser.</p>
        <div className="action-row"><button disabled={!history.length} className="danger-text" onClick={() => open('clear')}>Clear history</button><button className="primary" onClick={() => open(null)}>Done</button></div>
      </>}
      {panel === 'help' && <>
        <h3>Ask a question</h3><p>StudyDuck uses a built-in calculator and local study guides. Try “2x + 8 = 14” or “Explain the water cycle”. Choose Quiz mode to practice.</p>
        <h3>Bring your notes</h3><p>Use the paperclip to read printed English text from a photo or import a text file. Check the extracted text before sending.</p>
        <h3>Add to Home Screen</h3><p>On iPhone, use Safari’s Share menu. On Android, use Chrome’s menu. Choose Add to Home Screen to keep StudyDuck handy.</p>
      </>}
      {panel === 'streak' && <div className="streak-detail"><Flame size={66} /><h3>{streak} {streak === 1 ? 'day' : 'days'} in a row</h3><p>Come back tomorrow to keep your streak going, {name.trim() || 'Student'}.</p></div>}
      {(panel === 'delete' || panel === 'clear') && <>
        <p>{panel === 'delete' ? 'This removes the conversation from your study history.' : 'This removes all of your saved and recent study chats from this browser.'}</p>
        <div className="action-row"><button onClick={() => open(null)}>Cancel</button><button className="danger" onClick={() => {
          setHistory(panel === 'clear' ? [] : history.filter(t => t.id !== current?.id)); select(null);
        }}>Delete</button></div>
      </>}
    </Modal>}
  </div>;
}
