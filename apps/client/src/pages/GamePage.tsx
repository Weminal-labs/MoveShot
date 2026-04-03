import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { GameScene } from '../scenes/GameScene';
import { useNavigate } from 'react-router-dom';

export default function GamePage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    gameRef.current = new Phaser.Game({
      type: Phaser.AUTO,
      width: 800,
      height: 600,
      parent: containerRef.current,
      backgroundColor: '#0a0a1a',
      scene: [BootScene, GameScene],
      physics: { default: 'none' },
    });

    return () => {
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return (
    <div style={styles.wrapper}>
      <div style={styles.topBar}>
        <button style={styles.backBtn} onClick={() => navigate('/play')}>
          ← MENU
        </button>
        <span style={styles.title}>MOVESHOT</span>
        <span style={styles.hint}>WASD + Mouse Click to shoot | Arrows to move</span>
      </div>
      <div ref={containerRef} style={styles.canvas} />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    minHeight: '100vh',
    background: '#080810',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  topBar: {
    width: '100%',
    maxWidth: 800,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 16px',
    borderBottom: '1px solid #2a2a4a',
  },
  backBtn: {
    background: 'transparent',
    color: '#4ecdc4',
    border: '1px solid #4ecdc4',
    padding: '4px 12px',
    fontSize: '0.5rem',
    cursor: 'pointer',
  },
  title: {
    fontFamily: 'Press Start 2P, monospace',
    fontSize: '0.8rem',
    color: '#ffd700',
  },
  hint: {
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: '0.6rem',
    color: '#555577',
  },
  canvas: {
    marginTop: 8,
    border: '2px solid #2a2a4a',
  },
};
