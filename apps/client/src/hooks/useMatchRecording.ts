/**
 * Hook for on-chain match recording.
 * Listens for MATCH_ENDED events from the game and submits the server-attested result
 * to the match_registry Move contract via auto-signed transaction.
 */
import { useState, useCallback, useEffect } from 'react';
import { useWallet } from './useWallet';
import { CHAIN_ID, CONTRACT_ADDRESS, EXPLORER_URL } from '../config/chain';
import { MODULE_NAMES, TX_TYPE_URL } from '../config/contracts';
import { eventBridge } from '../bridge/EventBridge';

export type RecordingStatus = 'idle' | 'pending' | 'success' | 'error';

interface MatchAttestation {
  matchId: string;
  winner: string;
  loser: string;
  winnerScore: number;
  loserScore: number;
  signatureHex: string;
}

interface RecordingState {
  status: RecordingStatus;
  txHash: string | null;
  txUrl: string | null;
  error: string | null;
  lastAttestation: MatchAttestation | null;
}

export function useMatchRecording() {
  const { initiaAddress, requestTxSync } = useWallet();
  const [state, setState] = useState<RecordingState>({
    status: 'idle',
    txHash: null,
    txUrl: null,
    error: null,
    lastAttestation: null,
  });

  const recordMatch = useCallback(
    async (attestation: MatchAttestation) => {
      if (!initiaAddress || !requestTxSync) {
        console.log('[matchRecording] Wallet not connected — skipping on-chain recording');
        return;
      }

      setState((s) => ({ ...s, status: 'pending', lastAttestation: attestation, error: null }));
      eventBridge.emit('TX_PENDING', { functionName: 'record_match' });

      try {
        const { MsgExecute } = await import('@initia/initia.proto/initia/move/v1/tx');

        // Encode arguments as BCS bytes for the Move contract
        // match_id: vector<u8>
        // winner: address
        // loser: address
        // winner_score: u64
        // loser_score: u64
        // signature: vector<u8>
        const encoder = new TextEncoder();
        const matchIdBytes = encoder.encode(attestation.matchId);
        const signatureBytes = hexToBytes(attestation.signatureHex);

        // requestTxSync returns the tx hash string directly
        const hash = await requestTxSync({
          chainId: CHAIN_ID,
          messages: [
            {
              typeUrl: TX_TYPE_URL,
              value: MsgExecute.fromPartial({
                sender: initiaAddress,
                moduleAddress: CONTRACT_ADDRESS,
                moduleName: MODULE_NAMES.MATCH_REGISTRY,
                functionName: 'record_match',
                typeArgs: [],
                args: [
                  // config_addr (same as contract address)
                  encodeAddress(CONTRACT_ADDRESS),
                  // registry_addr
                  encodeAddress(CONTRACT_ADDRESS),
                  // match_id: vector<u8>
                  encodeVector(matchIdBytes),
                  // winner: address
                  encodeAddress(attestation.winner),
                  // loser: address
                  encodeAddress(attestation.loser),
                  // winner_score: u64
                  encodeU64(attestation.winnerScore),
                  // loser_score: u64
                  encodeU64(attestation.loserScore),
                  // signature: vector<u8>
                  encodeVector(signatureBytes),
                ],
              }),
            },
          ],
        });

        const txUrl = `${EXPLORER_URL}/txs/${hash}`;
        setState((s) => ({ ...s, status: 'success', txHash: hash, txUrl }));
        eventBridge.emit('TX_SUCCESS', { hash, functionName: 'record_match' });
        eventBridge.emit('MATCH_RECORDED', { txHash: hash });
        console.log('[matchRecording] Match recorded on-chain:', hash);
      } catch (err: unknown) {
        const msg = (err as Error)?.message ?? 'Failed to record match';
        setState((s) => ({ ...s, status: 'error', error: msg }));
        eventBridge.emit('TX_ERROR', { error: msg, functionName: 'record_match' });
        console.error('[matchRecording] Error:', err);
      }
    },
    [initiaAddress, requestTxSync],
  );

  const reset = useCallback(() => {
    setState({ status: 'idle', txHash: null, txUrl: null, error: null, lastAttestation: null });
  }, []);

  // Retry with last attestation
  const retry = useCallback(() => {
    if (state.lastAttestation) {
      recordMatch(state.lastAttestation);
    }
  }, [state.lastAttestation, recordMatch]);

  return {
    recordMatch,
    status: state.status,
    txHash: state.txHash,
    txUrl: state.txUrl,
    error: state.error,
    reset,
    retry,
  };
}

// ── BCS encoding helpers ──────────────────────────────────────────────────────
// Minimal BCS encoding for Move function args.
// In production, use @initia/initia.js bcs module.

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, '');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/** Encode a vector<u8> in BCS: ULEB128 length prefix + bytes */
function encodeVector(bytes: Uint8Array): Uint8Array {
  const lenBytes = ulebEncode(bytes.length);
  const result = new Uint8Array(lenBytes.length + bytes.length);
  result.set(lenBytes);
  result.set(bytes, lenBytes.length);
  return result;
}

/** Encode a u64 in BCS: 8-byte little-endian */
function encodeU64(val: number): Uint8Array {
  const bytes = new Uint8Array(8);
  let v = BigInt(val);
  for (let i = 0; i < 8; i++) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

/** Encode an address string to BCS bytes (32 bytes) */
function encodeAddress(addr: string): Uint8Array {
  if (addr.startsWith('0x')) {
    return hexToBytes(addr.padEnd(66, '0'));
  }
  // bech32 address: encode as UTF-8 padded to 32 bytes
  const raw = new TextEncoder().encode(addr);
  const padded = new Uint8Array(32);
  padded.set(raw.slice(0, 32));
  return padded;
}

function ulebEncode(n: number): Uint8Array {
  const bytes: number[] = [];
  do {
    let byte = n & 0x7f;
    n >>= 7;
    if (n !== 0) byte |= 0x80;
    bytes.push(byte);
  } while (n !== 0);
  return new Uint8Array(bytes);
}
