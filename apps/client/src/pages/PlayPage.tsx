import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { networkManager } from '../networking/network-manager';

type LobbyState =
  | 'menu'
  | 'searching'
  | 'waiting-room-code'
  | 'waiting-for-opponent'
  | 'bot-offer'
  | 'ready';

interface PlayerCard {
  name: string;
  index: 0 | 1;
  isBot?: boolean;
  isLocal?: boolean;
}

export default function PlayPage() {
  const navigate = useNavigate();
  const [lobbyState, setLobbyState] = useState<LobbyState>('menu');
  const [roomCode, setRoomCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [username] = useState(() => `Player${Math.floor(Math.random() * 9000) + 1000}`);
  const [players, setPlayers] = useState<PlayerCard[]>([]);
  const [localPlayerIndex, setLocalPlayerIndex] = useState<0 | 1>(0);
  const [botCountdown, setBotCountdown] = useState(5);
  const botTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const unsubs = [
      networkManager.on('welcome', ({ playerIndex, roomCode: code }) => {
        setLocalPlayerIndex(playerIndex);
        setRoomCode(code);
        setPlayers((prev) => {
          const updated = [...prev];
          updated[playerIndex] = { name: username, index: playerIndex, isLocal: true };
          return updated;
        });
        setLobbyState('waiting-for-opponent');
      }),

      networkManager.on('bot_offer', () => {
        setLobbyState('bot-offer');
        let count = 5;
        setBotCountdown(count);
        botTimer.current = setInterval(() => {
          count--;
          setBotCountdown(count);
          if (count <= 0) {
            clearInterval(botTimer.current!);
            networkManager.acceptBot();
          }
        }, 1000);
      }),

      networkManager.on('bot_joined', ({ playerIndex }) => {
        setPlayers((prev) => {
          const updated = [...prev];
          updated[playerIndex] = { name: 'Bot', index: playerIndex, isBot: true };
          return updated;
        });
        clearInterval(botTimer.current!);
        setLobbyState('ready');
        setTimeout(() => startGame(), 1000);
      }),

      networkManager.on('matchEnd', () => {
        setLobbyState('menu');
      }),

      networkManager.on('disconnected', () => {
        setLobbyState('menu');
        setPlayers([]);
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
      if (botTimer.current) clearInterval(botTimer.current);
    };
  }, [username]);

  // When 2 real players connect, the second player joining triggers the server to start — redirect both
  useEffect(() => {
    if (lobbyState !== 'waiting-for-opponent') return;
    // Server will send gameState immediately when match starts — listen for first tick
    const unsub = networkManager.on('gameState', () => {
      unsub();
      startGame();
    });
    return () => unsub();
  }, [lobbyState]);

  function startGame() {
    navigate('/game?mode=network');
  }

  async function handleQuickplay() {
    setLobbyState('searching');
    setPlayers([]);
    try {
      await networkManager.joinQuickplay({ username });
    } catch (e) {
      console.error(e);
      setLobbyState('menu');
    }
  }

  async function handleCreateRoom() {
    setPlayers([]);
    try {
      await networkManager.createPrivateRoom({ username });
      setLobbyState('waiting-room-code');
    } catch (e) {
      console.error(e);
      setLobbyState('menu');
    }
  }

  async function handleJoinByCode() {
    if (joinCode.length !== 6) {
      setJoinError('Code must be 6 characters');
      return;
    }
    setJoinError('');
    setPlayers([]);
    try {
      await networkManager.joinByCode(joinCode.toUpperCase(), { username });
    } catch {
      setJoinError('Room not found or full');
    }
  }

  function handleBack() {
    networkManager.leave();
    setLobbyState('menu');
    setPlayers([]);
  }

  return (
    <div style={s.page}>
      <div style={s.card}>
        {lobbyState === 'menu' && (
          <>
            <h1 style={s.title}>LOBBY</h1>
            <p style={s.username}>Playing as: <span style={s.nameHighlight}>{username}</span></p>

            <div style={s.btnGroup}>
              <button style={s.btn} onClick={handleQuickplay}>⚡ QUICK PLAY</button>
              <button style={s.btnSecondary} onClick={() => navigate('/game?mode=solo')}>🤖 VS BOT (Local)</button>
            </div>

            <div style={s.divider}>— or —</div>

            <div style={s.codeSection}>
              <button style={s.btnOutline} onClick={handleCreateRoom}>CREATE PRIVATE ROOM</button>
              <div style={s.joinRow}>
                <input
                  style={s.input}
                  placeholder="ROOM CODE"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && handleJoinByCode()}
                />
                <button style={s.btnSmall} onClick={handleJoinByCode}>JOIN</button>
              </div>
              {joinError && <p style={s.error}>{joinError}</p>}
            </div>

            <button style={s.backBtn} onClick={() => navigate('/')}>← BACK</button>
          </>
        )}

        {(lobbyState === 'searching' || lobbyState === 'waiting-for-opponent' || lobbyState === 'waiting-room-code') && (
          <>
            <h1 style={s.title}>
              {lobbyState === 'searching' ? 'FINDING MATCH...' : 'WAITING FOR OPPONENT'}
            </h1>

            {roomCode && (
              <div style={s.roomCodeBox}>
                <p style={s.roomCodeLabel}>ROOM CODE</p>
                <p style={s.roomCodeValue}>{roomCode}</p>
                <button style={s.copyBtn} onClick={() => navigator.clipboard.writeText(roomCode)}>
                  COPY
                </button>
              </div>
            )}

            <div style={s.spinner}>
              <SpinnerDots />
            </div>

            <div style={s.playerCards}>
              {[0, 1].map((i) => {
                const p = players[i];
                return (
                  <div key={i} style={{ ...s.playerCard, ...(p ? s.playerCardFilled : {}) }}>
                    {p ? (
                      <>
                        <div style={{ ...s.playerDot, background: i === 0 ? '#4ecdc4' : '#ff8c42' }} />
                        <span style={s.playerCardName}>{p.name}</span>
                        {p.isLocal && <span style={s.youBadge}>YOU</span>}
                      </>
                    ) : (
                      <span style={s.playerCardEmpty}>P{i + 1} — waiting...</span>
                    )}
                  </div>
                );
              })}
            </div>

            <button style={s.backBtn} onClick={handleBack}>← CANCEL</button>
          </>
        )}

        {lobbyState === 'bot-offer' && (
          <>
            <h1 style={s.title}>NO OPPONENTS FOUND</h1>
            <p style={s.subtitle}>Play against a bot instead?</p>
            <p style={s.countdown}>Auto-accepting in {botCountdown}s</p>
            <div style={s.btnGroup}>
              <button style={s.btn} onClick={() => { clearInterval(botTimer.current!); networkManager.acceptBot(); }}>
                PLAY VS BOT
              </button>
              <button style={s.btnSecondary} onClick={handleBack}>CANCEL</button>
            </div>
          </>
        )}

        {lobbyState === 'ready' && (
          <>
            <h1 style={s.title}>GET READY!</h1>
            <div style={s.spinner}><SpinnerDots /></div>
          </>
        )}
      </div>

      <p style={s.hint}>WASD / Arrows — move &amp; jump · Mouse — aim · Click / Space — shoot</p>
    </div>
  );
}

function SpinnerDots() {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            width: 10, height: 10,
            borderRadius: '50%',
            background: '#ffd700',
            animation: `pulse 1s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
      <style>{`@keyframes pulse { 0%,100%{opacity:.2;transform:scale(.8)} 50%{opacity:1;transform:scale(1.2)} }`}</style>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    background: '#0a0a1a',
    padding: 20,
  },
  card: {
    background: '#111128',
    border: '1px solid #2a2a4a',
    padding: '40px 48px',
    maxWidth: 480,
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 20,
  },
  title: { color: '#ffd700', fontSize: '1.2rem', letterSpacing: '0.1em' },
  subtitle: { color: '#aaaacc', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.85rem' },
  username: { color: '#555577', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem' },
  nameHighlight: { color: '#4ecdc4' },
  btnGroup: { display: 'flex', flexDirection: 'column', gap: 10, width: '100%' },
  btn: { background: '#ffd700', color: '#0a0a1a', border: 'none', padding: '14px', fontSize: '0.75rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace', boxShadow: '0 4px 0 #aa9000' },
  btnSecondary: { background: '#1a1a35', color: '#ffffff', border: '1px solid #2a2a4a', padding: '12px', fontSize: '0.7rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace' },
  btnOutline: { background: 'transparent', color: '#4ecdc4', border: '1px solid #4ecdc4', padding: '10px 20px', fontSize: '0.65rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace', width: '100%' },
  btnSmall: { background: '#ffd700', color: '#0a0a1a', border: 'none', padding: '10px 16px', fontSize: '0.65rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace' },
  backBtn: { background: 'transparent', color: '#555577', border: '1px solid #2a2a4a', padding: '8px 20px', fontSize: '0.55rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace', marginTop: 8 },
  divider: { color: '#333355', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem' },
  codeSection: { display: 'flex', flexDirection: 'column', gap: 10, width: '100%' },
  joinRow: { display: 'flex', gap: 8 },
  input: {
    background: '#0a0a1a', border: '1px solid #2a2a4a', color: '#ffffff',
    padding: '10px 12px', fontSize: '1rem', fontFamily: 'Press Start 2P, monospace',
    flex: 1, letterSpacing: '0.2em', outline: 'none',
  },
  error: { color: '#ff4444', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem' },
  spinner: { display: 'flex', justifyContent: 'center', padding: '16px 0' },
  roomCodeBox: { textAlign: 'center', border: '1px solid #ffd70044', padding: '16px 24px', background: '#0a0a1a' },
  roomCodeLabel: { color: '#555577', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.65rem', marginBottom: 8 },
  roomCodeValue: { color: '#ffd700', fontFamily: 'Press Start 2P, monospace', fontSize: '1.4rem', letterSpacing: '0.3em', marginBottom: 12 },
  copyBtn: { background: 'transparent', color: '#4ecdc4', border: '1px solid #4ecdc4', padding: '4px 12px', fontSize: '0.55rem', cursor: 'pointer', fontFamily: 'Press Start 2P, monospace' },
  playerCards: { display: 'flex', gap: 12, width: '100%' },
  playerCard: { flex: 1, border: '1px solid #2a2a4a', padding: '12px', display: 'flex', alignItems: 'center', gap: 8, minHeight: 48 },
  playerCardFilled: { borderColor: '#4ecdc444', background: '#1a1a35' },
  playerDot: { width: 10, height: 10, borderRadius: '50%', flexShrink: 0 },
  playerCardName: { color: '#ffffff', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem', flex: 1 },
  playerCardEmpty: { color: '#333355', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem', fontStyle: 'italic' },
  youBadge: { color: '#ffd700', fontFamily: 'Press Start 2P, monospace', fontSize: '0.45rem', border: '1px solid #ffd70044', padding: '2px 4px' },
  countdown: { color: '#ff8c42', fontFamily: 'Press Start 2P, monospace', fontSize: '0.8rem' },
  hint: { color: '#333355', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.65rem', textAlign: 'center' },
};
