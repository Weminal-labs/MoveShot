import { useCallback, useEffect, useMemo } from 'react';
import { useInterwovenKit } from '@initia/interwovenkit-react';
import { eventBridge } from '../bridge/EventBridge';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type IWKReturn = ReturnType<typeof useInterwovenKit> & Record<string, any>;

/** Validates a bech32 Initia address (init1...). */
function isValidInitiaAddress(addr: string): boolean {
  return typeof addr === 'string' && addr.startsWith('init1') && addr.length >= 39;
}

export function useWallet() {
  const { initiaAddress, openConnect, openWallet, requestTxSync, autoSign } = useInterwovenKit();

  const isConnected = useMemo(() => isValidInitiaAddress(initiaAddress ?? ''), [initiaAddress]);

  const truncatedAddress = useMemo(() => {
    if (!initiaAddress) return '';
    return `${initiaAddress.slice(0, 8)}...${initiaAddress.slice(-4)}`;
  }, [initiaAddress]);

  // Emit wallet connected event whenever address becomes available
  useEffect(() => {
    if (isConnected && initiaAddress) {
      eventBridge.emit('WALLET_CONNECTED', { address: initiaAddress });
    }
  }, [isConnected, initiaAddress]);

  const connect = useCallback(() => {
    openConnect();
  }, [openConnect]);

  const openWalletInfo = useCallback(() => {
    openWallet();
  }, [openWallet]);

  return {
    initiaAddress: initiaAddress ?? null,
    isConnected,
    truncatedAddress,
    connect,
    openWalletInfo,
    requestTxSync: requestTxSync as IWKReturn['requestTxSync'],
    autoSign: autoSign as IWKReturn['autoSign'],
  };
}
