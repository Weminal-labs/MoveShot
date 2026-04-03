/**
 * Server attestation module.
 * Generates and manages the server's ed25519 keypair.
 * Signs match results so the on-chain contract can verify authenticity.
 *
 * Key management:
 *  - On startup, load private key from SERVER_PRIVATE_KEY env var (hex)
 *  - If not set (local dev), generate a new ephemeral key and log the public key
 *  - The public key must be registered on-chain via game_config::register_server_key
 */

import * as ed from '@noble/ed25519';

// @noble/ed25519 v2 uses Web Crypto API by default in Node 20+
// For Node <20 compatibility, manually set up sha512 if needed
// No extra setup required in Node 20+ (uses globalThis.crypto)

// ── Key management ────────────────────────────────────────────────────────────

let privateKey: Uint8Array | null = null;
let publicKey: Uint8Array | null = null;

/** Load or generate the server keypair. Call once on startup. */
export async function initServerKey(): Promise<void> {
  const envKey = process.env.SERVER_PRIVATE_KEY;
  if (envKey) {
    privateKey = hexToBytes(envKey);
  } else {
    // Generate ephemeral key for local dev
    privateKey = ed.utils.randomSecretKey();
    console.warn(
      '[attestation] SERVER_PRIVATE_KEY not set — using ephemeral key (dev only)',
    );
  }

  publicKey = await ed.getPublicKeyAsync(privateKey as Uint8Array);
  console.log('[attestation] Server public key (register on-chain):', bytesToHex(publicKey));
}

/** Returns the server's public key bytes (32 bytes). */
export function getServerPublicKey(): Uint8Array {
  if (!publicKey) throw new Error('Server key not initialized — call initServerKey() first');
  return publicKey;
}

/** Returns the server's public key as a hex string. */
export function getServerPublicKeyHex(): string {
  return bytesToHex(getServerPublicKey());
}

// ── Message signing ───────────────────────────────────────────────────────────

export interface MatchAttestation {
  matchId: string;        // UUID string
  matchIdBytes: Uint8Array;
  winner: string;         // bech32 address
  loser: string;          // bech32 address
  winnerScore: number;
  loserScore: number;
  signature: Uint8Array;
  signatureHex: string;
}

/**
 * Sign a match result.
 * The canonical message mirrors what the Move contract reconstructs:
 *   match_id_len(1) || match_id || winner_bcs(32) || loser_bcs(32) || winner_score_le(8) || loser_score_le(8)
 */
export async function signMatchResult(
  matchId: string,
  winner: string,
  loser: string,
  winnerScore: number,
  loserScore: number,
): Promise<MatchAttestation> {
  if (!privateKey) throw new Error('Server key not initialized');

  const matchIdBytes = new TextEncoder().encode(matchId);
  const message = buildMessage(matchIdBytes, winner, loser, winnerScore, loserScore);
  const signature = await ed.signAsync(message, privateKey);

  return {
    matchId,
    matchIdBytes,
    winner,
    loser,
    winnerScore,
    loserScore,
    signature,
    signatureHex: bytesToHex(signature),
  };
}

/**
 * Build the canonical message for a match result.
 * Must match the `build_message` function in match_registry.move exactly.
 */
export function buildMessage(
  matchIdBytes: Uint8Array,
  winner: string,
  loser: string,
  winnerScore: number,
  loserScore: number,
): Uint8Array {
  const parts: Uint8Array[] = [];

  // match_id_len (1 byte) || match_id
  parts.push(new Uint8Array([matchIdBytes.length]));
  parts.push(matchIdBytes);

  // winner address as BCS (32 bytes for Move address)
  parts.push(addressToBytes(winner));

  // loser address as BCS (32 bytes)
  parts.push(addressToBytes(loser));

  // winner_score as 8-byte little-endian u64
  parts.push(u64ToLeBytes(winnerScore));

  // loser_score as 8-byte little-endian u64
  parts.push(u64ToLeBytes(loserScore));

  return concatBytes(parts);
}

// ── Encoding helpers ──────────────────────────────────────────────────────────

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, '');
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Convert a bech32 Initia address to 32-byte Move address representation.
 * Move addresses are 32 bytes (256-bit). Initia bech32 encodes the last 20 bytes.
 * We zero-pad to 32 bytes to match BCS encoding.
 */
function addressToBytes(addr: string): Uint8Array {
  // Strip bech32 prefix ("init1" → raw bytes)
  // For simplicity in MVP: use the hex representation of the address
  // In production, properly decode bech32 → 20-byte pubkey hash → pad to 32 bytes
  const hex = addr.replace(/^0x/, '');
  if (hex.length === 64) {
    // Already a hex address
    return hexToBytes(hex);
  }
  // Bech32 address: encode as UTF-8 bytes padded to 32 bytes
  // (matches what the server encodes; contract must decode the same way)
  const raw = new TextEncoder().encode(addr);
  const padded = new Uint8Array(32);
  padded.set(raw.slice(0, 32));
  return padded;
}

function u64ToLeBytes(val: number): Uint8Array {
  const bytes = new Uint8Array(8);
  let v = BigInt(val);
  for (let i = 0; i < 8; i++) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

function concatBytes(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}
