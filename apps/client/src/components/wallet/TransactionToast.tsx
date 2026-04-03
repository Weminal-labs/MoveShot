import React, { useEffect, useRef } from 'react';
import { EXPLORER_URL } from '../../config/chain';

type Status = 'pending' | 'success' | 'error';

interface Props {
  status: Status;
  txHash?: string | null;
  error?: string | null;
  onDismiss: () => void;
  autoDismissMs?: number;
}

export function TransactionToast({
  status,
  txHash,
  error,
  onDismiss,
  autoDismissMs = 6000,
}: Props) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (status !== 'pending') {
      timerRef.current = setTimeout(onDismiss, autoDismissMs);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [status, onDismiss, autoDismissMs]);

  const config: Record<Status, { color: string; label: string }> = {
    pending: { color: '#ffd700', label: 'Recording match on-chain...' },
    success: { color: '#4ecdc4', label: 'Match recorded on-chain!' },
    error: { color: '#ff6b6b', label: 'Recording failed' },
  };

  const { color, label } = config[status];

  return (
    <div style={styles.toast}>
      <div style={styles.bar(color)} />
      <div style={styles.content}>
        <span style={{ color, fontWeight: 'bold', fontSize: '0.75rem' }}>{label}</span>

        {status === 'pending' && <span style={styles.spinner}>⟳</span>}

        {status === 'success' && txHash && (
          <a
            href={`${EXPLORER_URL}/txs/${txHash}`}
            target="_blank"
            rel="noreferrer"
            style={styles.link}
          >
            View on InitiaScan →
          </a>
        )}

        {status === 'error' && error && (
          <span style={styles.errorMsg}>{error}</span>
        )}

        <button onClick={onDismiss} style={styles.close} title="Dismiss">
          ×
        </button>
      </div>
    </div>
  );
}

const styles = {
  toast: {
    position: 'fixed',
    bottom: 24,
    right: 24,
    background: '#1a1a35',
    border: '1px solid #2a2a4a',
    maxWidth: 340,
    zIndex: 9999,
    overflow: 'hidden',
  } as React.CSSProperties,

  bar: (color: string) =>
    ({
      height: 3,
      background: color,
      width: '100%',
    }) as React.CSSProperties,

  content: {
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    fontFamily: 'JetBrains Mono, monospace',
  } as React.CSSProperties,

  spinner: {
    display: 'inline-block',
    animation: 'spin 1s linear infinite',
    fontSize: '1rem',
    color: '#ffd700',
  } as React.CSSProperties,

  link: {
    color: '#4ecdc4',
    fontSize: '0.65rem',
    textDecoration: 'none',
  } as React.CSSProperties,

  errorMsg: {
    color: '#ff6b6b',
    fontSize: '0.65rem',
    maxWidth: 280,
    wordBreak: 'break-word',
  } as React.CSSProperties,

  close: {
    position: 'absolute',
    top: 8,
    right: 8,
    background: 'transparent',
    border: 'none',
    color: '#666',
    cursor: 'pointer',
    fontSize: '1rem',
    lineHeight: 1,
  } as React.CSSProperties,
};
