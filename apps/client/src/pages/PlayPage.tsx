import { useNavigate } from 'react-router-dom';

export default function PlayPage() {
  const navigate = useNavigate();

  return (
    <div style={styles.container}>
      <h1 style={styles.title}>LOBBY</h1>
      <p style={styles.subtitle}>Quickplay matchmaking — Phase 2</p>

      <button style={styles.btn} onClick={() => navigate('/game?mode=solo')}>
        PLAY VS BOT
      </button>

      <button style={styles.btnSecondary} onClick={() => navigate('/')}>
        BACK
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    background: '#0a0a1a',
  },
  title: {
    color: '#ffd700',
    fontSize: '2rem',
    marginBottom: 8,
  },
  subtitle: {
    color: '#aaaacc',
    fontFamily: 'JetBrains Mono, monospace',
    marginBottom: 40,
  },
  btn: {
    background: '#ffd700',
    color: '#0a0a1a',
    border: 'none',
    padding: '14px 40px',
    fontSize: '0.8rem',
    cursor: 'pointer',
    boxShadow: '0 4px 0 #aa9000',
  },
  btnSecondary: {
    background: 'transparent',
    color: '#4ecdc4',
    border: '1px solid #4ecdc4',
    padding: '12px 40px',
    fontSize: '0.7rem',
    cursor: 'pointer',
  },
};
