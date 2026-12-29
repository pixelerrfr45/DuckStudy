import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Home } from './study/Home';
import { Private } from './chat/Private';
import type { Room } from './chat/room';
import './style.css';

function App() {
  const [room, setRoom] = useState<Room | null>(null);
  const close = useCallback(() => setRoom(null), []);
  return room ? <Private room={room} close={close} /> : <Home openRoom={setRoom} />;
}

createRoot(document.getElementById('root')!).render(<App />);
