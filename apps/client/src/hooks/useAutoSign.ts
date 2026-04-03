import { useState, useCallback, useEffect } from 'react';
import { useWallet } from './useWallet';
import { CHAIN_ID } from '../config/chain';
import { eventBridge } from '../bridge/EventBridge';

export function useAutoSign() {
  const { autoSign, isConnected } = useWallet();
  const [isAutoSignEnabled, setIsAutoSignEnabled] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync auto-sign state when wallet connects / reconnects
  useEffect(() => {
    if (isConnected && autoSign) {
      // InterwovenKit exposes isEnabledByChain map
      const enabled = autoSign.isEnabledByChain?.[CHAIN_ID] ?? false;
      setIsAutoSignEnabled(enabled);
    } else {
      setIsAutoSignEnabled(false);
    }
  }, [isConnected, autoSign]);

  const enableAutoSign = useCallback(async (): Promise<boolean> => {
    if (!autoSign) {
      setError('Wallet not connected');
      return false;
    }

    setIsEnabling(true);
    setError(null);

    try {
      await autoSign.enable(CHAIN_ID);
      setIsAutoSignEnabled(true);
      eventBridge.emit('AUTO_SIGN_ENABLED', { chainId: CHAIN_ID });
      return true;
    } catch (err: unknown) {
      const msg = (err as Error)?.message ?? 'Unknown error';
      if (msg.includes('rejected') || msg.includes('denied') || msg.includes('cancelled')) {
        setError('Auto-signing declined. You can enable it later from wallet settings.');
      } else {
        setError(`Failed to enable auto-signing: ${msg}`);
      }
      return false;
    } finally {
      setIsEnabling(false);
    }
  }, [autoSign]);

  const disableAutoSign = useCallback(async () => {
    if (!autoSign) return;
    try {
      await autoSign.disable(CHAIN_ID);
      setIsAutoSignEnabled(false);
      eventBridge.emit('AUTO_SIGN_DISABLED', { chainId: CHAIN_ID });
    } catch (err: unknown) {
      const msg = (err as Error)?.message ?? 'Unknown error';
      // If authorization not found, treat as already disabled
      if (msg.includes('authorization not found') || msg.includes('not found')) {
        setIsAutoSignEnabled(false);
      } else {
        setError(`Failed to disable auto-signing: ${msg}`);
      }
    }
  }, [autoSign]);

  const clearError = useCallback(() => setError(null), []);

  return {
    isAutoSignEnabled,
    isEnabling,
    error,
    enableAutoSign,
    disableAutoSign,
    clearError,
  };
}
