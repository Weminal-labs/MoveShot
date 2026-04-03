import React from 'react';

interface Props {
  enabled: boolean;
  onEnable: () => Promise<boolean>;
  onDisable: () => Promise<void>;
}

export function AutoSignToggle({ enabled, onEnable, onDisable }: Props) {
  const handleToggle = () => {
    if (enabled) {
      onDisable();
    } else {
      onEnable();
    }
  };

  return (
    <div style={styles.row}>
      <div>
        <div style={styles.label}>Seamless Play</div>
        <div style={styles.desc}>{enabled ? 'No wallet popups' : 'Enable to skip popups'}</div>
      </div>
      <button
        onClick={handleToggle}
        style={styles.toggle(enabled)}
        title={enabled ? 'Disable auto-signing' : 'Enable auto-signing'}
      >
        {enabled ? 'ON' : 'OFF'}
      </button>
    </div>
  );
}

const styles = {
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 16px',
    gap: 12,
  } as React.CSSProperties,

  label: {
    fontSize: '0.75rem',
    color: '#ccc',
    fontFamily: 'JetBrains Mono, monospace',
  } as React.CSSProperties,

  desc: {
    fontSize: '0.6rem',
    color: '#666',
    fontFamily: 'JetBrains Mono, monospace',
    marginTop: 2,
  } as React.CSSProperties,

  toggle: (active: boolean) =>
    ({
      background: active ? '#4ecdc4' : '#333',
      color: active ? '#0a0a1a' : '#888',
      border: 'none',
      padding: '4px 10px',
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: '0.65rem',
      fontWeight: 'bold',
      cursor: 'pointer',
      flexShrink: 0,
    }) as React.CSSProperties,
};
