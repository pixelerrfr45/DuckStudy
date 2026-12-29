import { useEffect, useRef, useState } from 'react';
import { LockKeyhole, Mic, MicOff, Phone, PhoneOff, Video, VideoOff, Volume2 } from 'lucide-react';
import { Face } from '../Art';
import { timeString } from '../shared';
import { type CallSignal, type Room } from './room';

type Stage = 'Incoming' | 'Calling' | 'Connecting' | 'Connected';
type Call = {
  id: string; video: boolean; stage: Stage; offer?: RTCSessionDescriptionInit;
  pc?: RTCPeerConnection; local?: MediaStream; remote?: MediaStream;
  candidates: RTCIceCandidateInit[]; start?: number; timeout?: number;
  muted?: boolean; hidden?: boolean; remoteHidden?: boolean;
};

function Screen({ stream, self, hidden }: { stream: MediaStream; self?: boolean; hidden?: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = player.current!;
    el.srcObject = stream;
    el.play().catch(() => setBlocked(true));
    return () => { el.srcObject = null; };
  }, [stream]);
  return <>
    <video ref={player} autoPlay playsInline muted={self} className={(self ? 'self-view' : 'peer-view') + (hidden ? ' hidden-media' : '')} />
    {blocked && !self && <button className="primary listen" onClick={() => player.current?.play().then(() => setBlocked(false))}><Volume2 size={17} />Play audio</button>}
  </>;
}

function Duration({ start }: { start: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [start]);
  return <>{timeString(elapsed)}</>;
}

export function Calls({ room, notify, active }: { room: Room; notify: (msg: string) => void; active: (v: boolean) => void }) {
  const current = useRef<Call | null>(null);
  const [view, setView] = useState<Call | null>(null);
  function refresh() {
    const call = current.current;
    setView(call && { ...call });
    active(!!call);
  }
  function stop(reason?: string, signal?: 'end' | 'decline') {
    const call = current.current;
    if (!call) return;
    current.current = null;
    clearTimeout(call.timeout);
    if (signal && room.peer) void room.signal({ kind: signal, id: call.id }).catch(() => {});
    call.pc?.close();
    call.local?.getTracks().forEach(t => t.stop());
    call.remote?.getTracks().forEach(t => t.stop());
    refresh();
    if (reason) notify(reason);
  }
  function start(video: boolean, incoming?: CallSignal) {
    if (current.current) return;
    if (!room.peer) return notify('Your friend needs to be online for calls.');
    const call: Call = { id: incoming?.id || crypto.randomUUID(), video, stage: incoming ? 'Incoming' : 'Calling', offer: incoming?.sdp, candidates: [] };
    current.current = call;
    call.timeout = window.setTimeout(() => { if (call === current.current) stop('Call timed out.', 'end'); }, 55_000);
    refresh();
    if (!incoming) void connect(call);
  }
  async function remoteDescription(call: Call, sdp: RTCSessionDescriptionInit) {
    await call.pc!.setRemoteDescription(sdp);
    for (const ice of call.candidates.splice(0)) await call.pc!.addIceCandidate(ice);
  }
  async function connect(call: Call) {
    if (call.offer) { call.stage = 'Connecting'; refresh(); }
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw Error();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: call.video && { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }
      });
      if (current.current !== call) { stream.getTracks().forEach(t => t.stop()); return; }
      call.local = stream;
      const pc = call.pc = new RTCPeerConnection({ iceServers: room.ice });
      const queued: RTCIceCandidateInit[] = [];
      let announced = false;
      pc.onicecandidate = ({ candidate }) => {
        if (!candidate || current.current !== call) return;
        if (announced) void room.signal({ kind: 'ice', id: call.id, candidate: candidate.toJSON() }).catch(() => {});
        else queued.push(candidate.toJSON());
      };
      pc.ontrack = ({ streams }) => {
        if (current.current !== call) return;
        call.remote = streams[0];
        refresh();
      };
      pc.onconnectionstatechange = () => {
        if (current.current !== call) return;
        if (pc.connectionState === 'failed') stop('Couldn’t connect the call. A TURN relay may be needed.', 'end');
        if (pc.connectionState === 'connected') {
          clearTimeout(call.timeout);
          call.stage = 'Connected'; call.start ??= Date.now(); refresh();
        }
      };
      for (const track of stream.getTracks()) pc.addTrack(track, stream);
      refresh();
      if (call.offer) await remoteDescription(call, call.offer);
      const sdp = call.offer ? await pc.createAnswer() : await pc.createOffer();
      await pc.setLocalDescription(sdp);
      if (call !== current.current) return;
      await room.signal({ kind: call.offer ? 'answer' : 'offer', id: call.id, video: call.video, sdp });
      announced = true;
      for (const candidate of queued) await room.signal({ kind: 'ice', id: call.id, candidate });
    } catch {
      if (current.current === call) stop(`Couldn’t start the call. Check your microphone${call.video ? ' and camera' : ''} permissions and connection.`, 'end');
    }
  }

  useEffect(() => {
    room.onCall = async signal => {
      const call = current.current;
      if (signal.kind === 'offer' && signal.sdp?.type === 'offer') {
        if (call) { void room.signal({ kind: 'decline', id: signal.id }).catch(() => {}); return; }
        start(!!signal.video, signal);
        return;
      }
      if (!call || signal.id !== call.id) return;
      try {
        switch (signal.kind) {
          case 'end': stop('Call ended.'); break;
          case 'decline': stop('Call declined.'); break;
          case 'camera': call.remoteHidden = !signal.video; refresh(); break;
          case 'answer':
            if (!call.offer && signal.sdp?.type === 'answer') {
              call.stage = 'Connecting'; refresh(); await remoteDescription(call, signal.sdp);
            }
            break;
          case 'ice':
            if (!signal.candidate) break;
            if (call.pc?.remoteDescription) await call.pc.addIceCandidate(signal.candidate);
            else if (call.candidates.length < 100) call.candidates.push(signal.candidate);
        }
      } catch { if (call === current.current) stop('Call connection failed.', 'end'); }
    };
    return () => { room.onCall = () => {}; stop(); };
  }, [room]);
  useEffect(() => { if (!room.peer) stop('Your friend disconnected.'); }, [room.peer]);

  function toggle(video: boolean) {
    const call = current.current;
    if (!call?.local) return;
    if (video) {
      call.hidden = !call.hidden;
      call.local.getVideoTracks().forEach(t => { t.enabled = !call.hidden; });
      void room.signal({ kind: 'camera', id: call.id, video: !call.hidden }).catch(() => {});
    } else {
      call.muted = !call.muted;
      call.local.getAudioTracks().forEach(t => { t.enabled = !call.muted; });
    }
    refresh();
  }
  return <>
    <button className="icon" title="Voice call" aria-label="Voice call" onClick={() => start(false)}><Phone size={21} /></button>
    <button className="icon" title="Video call" aria-label="Video call" onClick={() => start(true)}><Video size={23} /></button>
    {view && <div className="call-screen" role="dialog" aria-label={view.video ? 'Video call' : 'Voice call'}>
      {view.remote && <Screen stream={view.remote} hidden={!view.video || view.remoteHidden} />}
      {view.local && view.video && <Screen stream={view.local} self hidden={view.hidden} />}
      <div className={`call-contact ${view.remote && view.video && !view.remoteHidden ? 'minified' : ''}`}>
        <Face size={104} /><h2>Friend</h2>
        <p>{view.start ? <Duration start={view.start} /> : view.stage === 'Incoming' ? `Incoming ${view.video ? 'video' : 'voice'} call` : `${view.stage}…`}</p>
      </div>
      <div className="call-bottom">
        <span><LockKeyhole size={14} />End-to-end encrypted</span>
        <div className="call-buttons">
          {view.stage === 'Incoming' ? <>
            <button aria-label="Decline call" className="decline" onClick={() => stop(undefined, 'decline')}><PhoneOff /></button>
            <button aria-label="Accept call" className="accept" onClick={() => current.current && void connect(current.current)}>{view.video ? <Video /> : <Phone />}</button>
          </> : <>
            <button aria-label={view.muted ? 'Unmute' : 'Mute'} aria-pressed={!!view.muted} onClick={() => toggle(false)}>{view.muted ? <MicOff /> : <Mic />}</button>
            <button aria-label="End call" className="decline" onClick={() => stop(undefined, 'end')}><PhoneOff /></button>
            {view.video && <button aria-label={view.hidden ? 'Enable camera' : 'Disable camera'} aria-pressed={!!view.hidden} onClick={() => toggle(true)}>{view.hidden ? <VideoOff /> : <Video />}</button>}
          </>}
        </div>
      </div>
    </div>}
  </>;
}
