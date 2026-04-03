import React, { useState } from 'react';
import { useWallet } from '../../hooks/useWallet';
import { useAutoSign } from '../../hooks/useAutoSign';
import { WalletDropdown } from './WalletDropdown';

export function ConnectButton() {
  const { isConnected, truncatedAddress, connect, openWalletInfo } = useWallet();
  const { isAutoSignEnabled } = useAutoSign();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  if (!isConnected) {
    return (
      <button onClick={connect} style={styles.connectBtn}>
        Connect Wallet
      </button>
    );
  }

  return (
    <div style={{ position: 'relative' }}>
      <button
        onClick={() => setDropdownOpen((v) => !v)}
        style={styles.addressBtn}
        title="Wallet options"
      >
        <span style={styles.dot(isAutoSignEnabled)} />
        {truncatedAddress}
      </button>

      {dropdownOpen && (
        <WalletDropdown
          onClose={() => setDropdownOpen(false)}
          onOpenWallet={openWalletInfo}
        />
      )}
    </div>
  );
}

const styles = {
  connectBtn: {
    background: '#ffd700',
    color: '#0a0a1a',
    border: 'none',
    padding: '8px 18px',
    fontFamily: 'JetBrains Mono, monospace',
    fontWeight: 'bold',
    fontSize: '0.8rem',
    cursor: 'pointer',
    letterSpacing: '0.05em',
  } as React.CSSProperties,

  addressBtn: {
    background: 'transparent',
    color: '#4ecdc4',
    border: '1px solid #4ecdc4',
    padding: '8px 16px',
    fontFamily: 'JetBrains Mono, monospace',
    fontSize: '0.75rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  } as React.CSSProperties,

  dot: (active: boolean) =>
    ({
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: active ? '#4ecdc4' : '#666',
      flexShrink: 0,
    }) as React.CSSProperties,
};
