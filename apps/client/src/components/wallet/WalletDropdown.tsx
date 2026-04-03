import React, { useEffect, useRef } from 'react';
import { useWallet } from '../../hooks/useWallet';
import { useAutoSign } from '../../hooks/useAutoSign';
import { AutoSignToggle } from './AutoSignToggle';

interface Props {
  onClose: () => void;
  onOpenWallet: () => void;
}

export function WalletDropdown({ onClose, onOpenWallet }: Props) {
  const { initiaAddress } = useWallet();
  const { isAutoSignEnabled, enableAutoSign, disableAutoSign } = useAutoSign();
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const copyAddress = () => {
    if (initiaAddress) navigator.clipboard.writeText(initiaAddress);
  };

  return (
    <div ref={ref} style={styles.dropdown}>
      <div style={styles.address}>{initiaAddress}</div>

      <button style={styles.item} onClick={copyAddress}>
        Copy Address
      </button>

      <button style={styles.item} onClick={onOpenWallet}>
        Wallet Info
      </button>

      <div style={styles.divider} />

      <AutoSignToggle
        enabled={isAutoSignEnabled}
        onEnable={enableAutoSign}
        onDisable={disableAutoSign}
      />
    </div>
  );
}

const styles = {
  dropdown: {
    position: 'absolute',
    top: '100%',
    right: 0,
    marginTop: 4,
    background: '#1a1a35',
    border: '1px solid #2a2a4a',
    minWidth: 220,
    zIndex: 1000,
    padding: '8px 0',
  } as React.CSSProperties,

  address: {
    padding: '8px 16px',
    fontSize: '0.65rem',
    color: '#888',
    fontFamily: 'JetBrains Mono, monospace',
    wordBreak: 'break-all',
    borderBottom: '1px solid #2a2a4a',
    marginBottom: 4,
  } as React.CSSProperties,

  item: {
    display: 'block',
    width: '100%',
    padding: '8px 16px',
    background: 'transparent',
    border: 'none',
    color: '#ccc',
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: '0.75rem',
    cursor: 'pointer',
    textAlign: 'left',
  } as React.CSSProperties,

  divider: {
    height: 1,
    background: '#2a2a4a',
    margin: '4px 0',
  } as React.CSSProperties,
};
