import { useNavigate } from 'react-router-dom';
import { ConnectButton } from '../components/wallet/ConnectButton';
import { useWallet } from '../hooks/useWallet';
import { useAutoSign } from '../hooks/useAutoSign';

export default function HomePage() {
  const navigate = useNavigate();
  const { isConnected } = useWallet();
  const { isAutoSignEnabled, enableAutoSign, error: autoSignError } = useAutoSign();

  return (
    <div style={styles.container}>
      {/* Top-right wallet connect */}
      <div style={styles.topBar}>
        <ConnectButton />
      </div>

      <div style={styles.hero}>
        <h1 style={styles.title}>MOVESHOT</h1>
        <p style={styles.subtitle}>Competitive 2D Shooter on Initia Blockchain</p>
        <p style={styles.tagline}>Own your weapons. Record your wins on-chain.</p>

        {/* Auto-sign prompt shown after wallet connection */}
        {isConnected && !isAutoSignEnabled && (
          <div style={styles.autoSignBanner}>
            <span>Enable Seamless Play — approve once, zero wallet popups during matches.</span>
            <button style={styles.enableBtn} onClick={enableAutoSign}>
              Enable
            </button>
          </div>
        )}
        {autoSignError && <p style={styles.errorText}>{autoSignError}</p>}

        <button style={styles.ctaBtn} onClick={() => navigate('/play')}>
          PLAY NOW
        </button>

        <div style={styles.features}>
          <div style={styles.featureCard}>
            <span style={styles.featureIcon}>⚔️</span>
            <h3 style={styles.featureTitle}>Fast PvP Combat</h3>
            <p style={styles.featureDesc}>Best-of-3 rounds, 30 seconds each. No respawns.</p>
          </div>
          <div style={styles.featureCard}>
            <span style={styles.featureIcon}>🔗</span>
            <h3 style={styles.featureTitle}>On-Chain Records</h3>
            <p style={styles.featureDesc}>Every match result recorded on Initia Minitia.</p>
          </div>
          <div style={styles.featureCard}>
            <span style={styles.featureIcon}>🎮</span>
            <h3 style={styles.featureTitle}>True Ownership</h3>
            <p style={styles.featureDesc}>Weapon skins are Move resources. Yours forever.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  topBar: {
    position: 'fixed',
    top: 16,
    right: 16,
    zIndex: 100,
  },
  autoSignBanner: {
    background: '#1a1a35',
    border: '1px solid #4ecdc4',
    color: '#4ecdc4',
    padding: '10px 16px',
    marginBottom: 24,
    fontSize: '0.7rem',
    fontFamily: 'JetBrains Mono, monospace',
    display: 'flex',
    alignItems: 'center',
    gap: 16,
    maxWidth: 600,
    margin: '0 auto 24px auto',
  },
  enableBtn: {
    background: '#4ecdc4',
    color: '#0a0a1a',
    border: 'none',
    padding: '6px 14px',
    fontFamily: 'JetBrains Mono, monospace',
    fontWeight: 'bold',
    fontSize: '0.7rem',
    cursor: 'pointer',
    flexShrink: 0,
  },
  errorText: {
    color: '#ff6b6b',
    fontSize: '0.7rem',
    fontFamily: 'JetBrains Mono, monospace',
    marginBottom: 12,
  },
  container: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(135deg, #0a0a1a 0%, #111128 50%, #0a0a1a 100%)',
  },
  hero: {
    textAlign: 'center',
    maxWidth: 800,
    padding: '40px 20px',
  },
  title: {
    fontSize: '4rem',
    color: '#ffd700',
    textShadow: '0 0 20px #ffd70066, 4px 4px 0 #aa9000',
    letterSpacing: '0.1em',
    marginBottom: 16,
  },
  subtitle: {
    fontSize: '1rem',
    color: '#4ecdc4',
    marginBottom: 12,
    fontFamily: 'JetBrains Mono, monospace',
  },
  tagline: {
    fontSize: '0.85rem',
    color: '#aaaacc',
    marginBottom: 40,
    fontFamily: 'JetBrains Mono, monospace',
  },
  ctaBtn: {
    background: '#ffd700',
    color: '#0a0a1a',
    border: 'none',
    padding: '16px 48px',
    fontSize: '1rem',
    cursor: 'pointer',
    marginBottom: 60,
    boxShadow: '0 4px 0 #aa9000, 0 0 20px #ffd70044',
    transition: 'transform 0.1s, box-shadow 0.1s',
  },
  features: {
    display: 'flex',
    gap: 24,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  featureCard: {
    background: '#1a1a35',
    border: '1px solid #2a2a4a',
    padding: '24px 20px',
    width: 200,
    textAlign: 'center',
  },
  featureIcon: {
    fontSize: '2rem',
    display: 'block',
    marginBottom: 12,
  },
  featureTitle: {
    fontSize: '0.55rem',
    color: '#ffd700',
    marginBottom: 8,
  },
  featureDesc: {
    fontSize: '0.75rem',
    color: '#aaaacc',
    fontFamily: 'JetBrains Mono, monospace',
    lineHeight: 1.5,
  },
};
