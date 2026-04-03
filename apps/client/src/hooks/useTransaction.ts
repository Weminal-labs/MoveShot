import { useState, useCallback, useRef } from 'react';
import { useWallet } from './useWallet';
import { CHAIN_ID, CONTRACT_ADDRESS } from '../config/chain';
import { TX_TYPE_URL } from '../config/contracts';
import { eventBridge } from '../bridge/EventBridge';

const MIN_TX_INTERVAL_MS = 5_000;

interface SendTxParams {
  moduleName: string;
  functionName: string;
  typeArgs?: string[];
  args?: Uint8Array[];
}

interface TxResult {
  txHash: string | null;
  isPending: boolean;
  error: string | null;
}

export function useTransaction() {
  const { initiaAddress, requestTxSync } = useWallet();
  const [state, setState] = useState<TxResult>({ txHash: null, isPending: false, error: null });
  const lastTxTimeRef = useRef(0);

  const send = useCallback(
    async ({ moduleName, functionName, typeArgs = [], args = [] }: SendTxParams) => {
      const now = Date.now();
      const elapsed = now - lastTxTimeRef.current;
      if (elapsed < MIN_TX_INTERVAL_MS) {
        const wait = Math.ceil((MIN_TX_INTERVAL_MS - elapsed) / 1000);
        setState((s) => ({ ...s, error: `Please wait ${wait}s before sending another transaction.` }));
        return null;
      }

      if (!initiaAddress || !requestTxSync) {
        setState((s) => ({ ...s, error: 'Wallet not connected' }));
        return null;
      }

      setState({ txHash: null, isPending: true, error: null });
      eventBridge.emit('TX_PENDING', { functionName });

      try {
        // Dynamic import to avoid bundling proto types at startup
        const { MsgExecute } = await import('@initia/initia.proto/initia/move/v1/tx');

        // requestTxSync returns the tx hash string directly
        const hash = await requestTxSync({
          chainId: CHAIN_ID,
          messages: [
            {
              typeUrl: TX_TYPE_URL,
              value: MsgExecute.fromPartial({
                sender: initiaAddress,
                moduleAddress: CONTRACT_ADDRESS,
                moduleName,
                functionName,
                typeArgs,
                args,
              }),
            },
          ],
        });

        lastTxTimeRef.current = Date.now();
        setState({ txHash: hash, isPending: false, error: null });
        eventBridge.emit('TX_SUCCESS', { hash, functionName });
        return hash;
      } catch (err: unknown) {
        let message = (err as Error)?.message ?? 'Transaction failed';

        if (message.includes('insufficient funds') || message.includes('insufficient fee')) {
          message = 'Insufficient INIT for gas fees. Visit the faucet to get testnet tokens.';
        }

        setState({ txHash: null, isPending: false, error: message });
        eventBridge.emit('TX_ERROR', { error: message, functionName });
        return null;
      }
    },
    [initiaAddress, requestTxSync],
  );

  const clearError = useCallback(() => setState((s) => ({ ...s, error: null })), []);

  return {
    send,
    isPending: state.isPending,
    txHash: state.txHash,
    error: state.error,
    clearError,
  };
}
