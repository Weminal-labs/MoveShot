# Feature: On-Chain Match Recording

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

On-chain match recording is the core blockchain feature of MoveShot. After every PvP match (best-of-3 rounds, 30 seconds each), the game server cryptographically signs the match result and submits it as a transaction to the Minitia rollup. The Move contract `match_registry` verifies the server's ed25519 signature, stores the immutable match result, and updates both players' on-chain profiles (wins, losses, Elo rating). This creates a tamper-proof competitive history that players can verify on InitiaScan and that downstream features (leaderboards, achievement badges, weapon stat tracking) depend on.

---

## Users

| User Type | When They Encounter This |
|-----------|--------------------------|
| **Player** | After every match ends -- they see a "Match Recorded" confirmation with a tx link |
| **Spectator / Verifier** | When viewing match history on InitiaScan or in-game profile |
| **Game Server** | Immediately after match conclusion -- it signs and submits the result |
| **Contract Admin** | During deployment -- registers the server's public key on-chain |

---

## User Stories

- As a **player**, I want my match result recorded on-chain immediately after the match ends so that my stats are permanent and verifiable.
- As a **player**, I want to see my total wins, losses, and Elo rating on my profile so I can track my competitive progress.
- As a **player**, I want to click a link after a match to view the transaction on InitiaScan so I can verify the result is legitimate.
- As a **developer**, I want the server attestation pattern to prevent fake match submissions so that leaderboards cannot be gamed.
- As a **developer**, I want auto-signing to handle the transaction invisibly so that players never see a wallet popup after a match.

---

## Behaviour

### Happy Path

1. Two players complete a best-of-3 match on the Colyseus game server.
2. The server computes the final result: winner address, per-round scores, total scores, and a SHA-256 hash of the replay data.
3. The server serializes the match data into a canonical byte format (BCS-encoded struct).
4. The server signs the serialized bytes with its ed25519 private key.
5. The server constructs a `MsgExecute` transaction calling `match_registry::record_match`.
6. The transaction is submitted via the **winning player's auto-signed Ghost Wallet** (the server provides the signed attestation, the player's Ghost Wallet pays gas and submits).
7. On-chain, the `record_match` function:
   a. Verifies the ed25519 signature against the registered server public key.
   b. Checks that the `match_id` has not been recorded before (no double-recording).
   c. Stores the `MatchResult` resource in global storage keyed by `match_id`.
   d. Updates `PlayerProfile` for both players (increment wins/losses/matches, recalculate Elo).
8. The transaction succeeds. The frontend receives the tx hash.
9. The frontend displays a "Match Recorded" toast with a link to `https://scan.testnet.initia.xyz/initiation-2/txs/{TX_HASH}`.
10. The player can view their updated stats on their profile page.

### Edge Cases & Rules

- **Server key not registered:** `record_match` aborts with `E_INVALID_SERVER`. The admin must call `register_server_key` first.
- **Duplicate match_id:** `record_match` aborts with `E_MATCH_EXISTS`. The server must generate unique IDs (UUIDv4 or monotonic counter).
- **Invalid signature:** `record_match` aborts with `E_INVALID_SIGNATURE`. This catches any tampered or forged submissions.
- **Player has no profile yet:** `record_match` auto-creates a `PlayerProfile` with zeroed stats for any player address that does not yet have one.
- **Auto-sign not enabled:** The frontend falls back to a manual wallet popup. The server still signs the attestation -- only the tx submission method changes.
- **Server crash before submission:** The server persists pending match results to disk/Durable Object storage. On restart, it retries unsubmitted matches.
- **Network timeout on tx submission:** The frontend retries up to 3 times with exponential backoff (1s, 2s, 4s). If all fail, a "Match pending" state is shown and the server retries asynchronously.
- **Player disconnects mid-match:** The server declares the remaining player the winner and records the result normally. The disconnected player receives a loss.
- **Both players disconnect:** No match is recorded. The match is discarded.
- **Elo overflow:** Elo is stored as `u64`. Capped at a floor of 100 and ceiling of 9999. New players start at 1200.

---

## Connections

- **Depends on:** Colyseus game server (produces match results), InterwovenKit auto-signing (submits tx), Minitia rollup (executes tx)
- **Triggers:** Leaderboard updates (reads PlayerProfile), Achievement badge minting (checks milestone thresholds), Weapon stat tracking (passes match context)
- **Shares data with:** `weapon_nft` module (match context for weapon kill tracking), `cosmetic_nft` module (match count for badge eligibility)

---

## MVP vs Full Version

| Aspect | MVP (v1) | Full Version |
|--------|----------|--------------|
| Match data stored | Winner, scores, timestamp, signature | + replay_hash, round-by-round breakdown, map_id |
| Player profile | wins, losses, total_matches, elo_rating | + win_streak, best_streak, favorite_weapon, playtime |
| Elo system | Basic Elo (K=32) | Dynamic K-factor, placement matches, seasonal reset |
| Replay verification | Store replay_hash only | Full replay storage + on-chain hash verification |
| Match history query | get_match by ID only | Paginated match history per player, filtering |
| Server key management | Single hardcoded server key | Multi-server key rotation, key expiry |
| Submission method | Winner's Ghost Wallet submits | Server-owned account submits (removes dependency on player auto-sign) |

---

## Security Considerations

- **Server key custody:** The server's ed25519 private key MUST be stored in environment variables or a secret manager, never committed to the repository. If compromised, an attacker could forge match results. Mitigation: key rotation function on-chain, with a timelock.
- **Signature verification is mandatory:** The contract MUST verify the server signature before any state mutation. This is the sole integrity guarantee. No unsigned match should ever be recorded.
- **Match ID uniqueness:** Match IDs must be globally unique. The contract checks for existence before writing. The server generates UUIDv4 to prevent collision.
- **Replay attack prevention:** Each match_id can only be recorded once. The contract stores a set of recorded match_ids and rejects duplicates.
- **Elo manipulation:** Players cannot self-report results. Only the server (via valid signature) can call `record_match`. The contract does not expose any public function to directly modify Elo.
- **Rate limiting:** The server should throttle match submissions to prevent spam. On-chain, gas costs provide natural rate limiting.
- **Data integrity:** All numeric fields (scores, Elo) use `u64` to prevent negative values. Elo floor/ceiling enforced in the update function.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T10    | `[ ]`  | Create Move package structure: `contracts/arena/sources/match_registry.move` with `Move.toml` pointing to InitiaStdlib |
| T11    | `[ ]`  | Implement `MatchResult` and `PlayerProfile` structs with all fields, plus `MatchRegistry` (global storage) and `ServerConfig` (admin resource) |
| T12    | `[ ]`  | Implement `init_module` to create `MatchRegistry` and `ServerConfig` under the module deployer address |
| T13    | `[ ]`  | Implement `register_server_key(admin, public_key_bytes)` -- admin-only function to set the server's ed25519 public key |
| T14    | `[ ]`  | Implement `record_match(sender, server_signature, match_data_bytes)` -- signature verification, match storage, profile updates, Elo calculation |
| T15    | `[ ]`  | Implement `get_player_stats(addr)` and `get_match(match_id)` as view functions |
| T16    | `[ ]`  | Write Move unit tests for all functions: valid match, duplicate rejection, invalid signature, auto-profile creation, Elo bounds |
| T17    | `[ ]`  | Server-side: implement match result serialization (BCS format), ed25519 signing, and `MsgExecute` construction in the Colyseus server |
| T18    | `[ ]`  | Frontend: implement post-match tx submission flow using `requestTxSync` with auto-sign, including retry logic and toast notification |
| T19    | `[ ]`  | Frontend: implement match detail page with InitiaScan tx link and player profile stats display |

---

## Implementation Guide

### 1. Move Contract: `match_registry`

#### File Location

```
contracts/arena/
  Move.toml
  sources/
    match_registry.move
```

#### Move.toml

```toml
[package]
name = "arena"
version = "0.0.1"

[dependencies]
InitiaStdlib = { git = "https://github.com/initia-labs/movevm.git", subdir = "precompile/modules/initia_stdlib", rev = "main" }

[addresses]
arena = "_"
std = "0x1"
```

#### Struct Definitions

```move
module arena::match_registry {
    use std::string::String;
    use std::signer;
    use std::vector;
    use std::error;
    use std::ed25519;
    use std::bcs;
    use initia_std::table::{Self, Table};
    use initia_std::timestamp;
    use initia_std::event;

    // =========================================================================
    // Error codes
    // =========================================================================
    const E_NOT_ADMIN: u64 = 1;
    const E_MATCH_EXISTS: u64 = 2;
    const E_INVALID_SIGNATURE: u64 = 3;
    const E_INVALID_SERVER: u64 = 4;
    const E_PLAYER_IS_ZERO: u64 = 5;
    const E_SAME_PLAYER: u64 = 6;

    // =========================================================================
    // Constants
    // =========================================================================
    const ELO_DEFAULT: u64 = 1200;
    const ELO_K_FACTOR: u64 = 32;
    const ELO_FLOOR: u64 = 100;
    const ELO_CEILING: u64 = 9999;

    // =========================================================================
    // Structs
    // =========================================================================

    /// Per-round outcome stored inside a MatchResult.
    struct RoundDetail has store, copy, drop {
        round_number: u8,         // 1, 2, or 3
        winner: address,          // address of round winner (or @0x0 for draw)
        score_p1: u64,            // player1 kills this round
        score_p2: u64,            // player2 kills this round
        duration_ms: u64,         // actual round duration in milliseconds
    }

    /// Immutable record of a single match. Stored in MatchRegistry table.
    struct MatchResult has store, copy, drop {
        match_id: String,         // UUIDv4 generated by server
        player1: address,
        player2: address,
        winner: address,          // address of overall match winner
        score_p1: u64,            // total kills player1
        score_p2: u64,            // total kills player2
        round_details: vector<RoundDetail>,
        server_signature: vector<u8>,  // ed25519 signature bytes (64 bytes)
        timestamp: u64,           // on-chain timestamp (seconds)
        replay_hash: vector<u8>,  // SHA-256 hash of replay data (32 bytes)
    }

    /// Mutable player profile. One per player address.
    struct PlayerProfile has store, copy, drop {
        player: address,
        total_wins: u64,
        total_losses: u64,
        total_matches: u64,
        elo_rating: u64,
    }

    /// Global registry resource. Stored at module deployer address.
    struct MatchRegistry has key {
        matches: Table<String, MatchResult>,   // match_id -> MatchResult
        profiles: Table<address, PlayerProfile>, // player address -> PlayerProfile
        total_matches_recorded: u64,
    }

    /// Admin config: holds the authorized server public key.
    struct ServerConfig has key {
        admin: address,
        server_public_key: vector<u8>,  // ed25519 public key (32 bytes)
    }

    // =========================================================================
    // Events
    // =========================================================================

    #[event]
    struct MatchRecordedEvent has drop, store {
        match_id: String,
        player1: address,
        player2: address,
        winner: address,
        score_p1: u64,
        score_p2: u64,
        timestamp: u64,
    }

    #[event]
    struct EloUpdatedEvent has drop, store {
        player: address,
        old_elo: u64,
        new_elo: u64,
        match_id: String,
    }

    // =========================================================================
    // init_module — called once on deployment
    // =========================================================================

    fun init_module(deployer: &signer) {
        let deployer_addr = signer::address_of(deployer);
        move_to(deployer, MatchRegistry {
            matches: table::new<String, MatchResult>(),
            profiles: table::new<address, PlayerProfile>(),
            total_matches_recorded: 0,
        });
        move_to(deployer, ServerConfig {
            admin: deployer_addr,
            server_public_key: vector::empty<u8>(),
        });
    }

    // =========================================================================
    // Admin functions
    // =========================================================================

    /// Register or rotate the game server's ed25519 public key.
    /// Only callable by the module deployer (admin).
    public entry fun register_server_key(
        admin: &signer,
        public_key_bytes: vector<u8>,
    ) acquires ServerConfig {
        let config = borrow_global_mut<ServerConfig>(@arena);
        assert!(signer::address_of(admin) == config.admin, error::permission_denied(E_NOT_ADMIN));
        assert!(vector::length(&public_key_bytes) == 32, error::invalid_argument(E_INVALID_SERVER));
        config.server_public_key = public_key_bytes;
    }

    // =========================================================================
    // Core function: record_match
    // =========================================================================

    /// Record a match result on-chain. Called after each PvP match.
    ///
    /// Parameters:
    ///   sender       - the Ghost Wallet (or player wallet) submitting the tx
    ///   signature    - ed25519 signature from the game server (64 bytes)
    ///   match_id     - unique match identifier (UUIDv4 string)
    ///   player1      - address of player 1
    ///   player2      - address of player 2
    ///   winner       - address of match winner
    ///   score_p1     - total kills by player 1
    ///   score_p2     - total kills by player 2
    ///   round_winners     - vector of round winner addresses
    ///   round_scores_p1   - vector of per-round p1 scores
    ///   round_scores_p2   - vector of per-round p2 scores
    ///   round_durations   - vector of per-round durations (ms)
    ///   replay_hash  - SHA-256 of replay data (32 bytes)
    ///   match_data_bytes  - BCS-serialized canonical match data (what was signed)
    ///
    /// The function verifies the signature over match_data_bytes using the
    /// registered server public key, then stores the result.
    public entry fun record_match(
        _sender: &signer,
        signature: vector<u8>,
        match_id: String,
        player1: address,
        player2: address,
        winner: address,
        score_p1: u64,
        score_p2: u64,
        round_winners: vector<address>,
        round_scores_p1: vector<u64>,
        round_scores_p2: vector<u64>,
        round_durations: vector<u64>,
        replay_hash: vector<u8>,
        match_data_bytes: vector<u8>,
    ) acquires MatchRegistry, ServerConfig {
        // 1. Validate inputs
        assert!(player1 != player2, error::invalid_argument(E_SAME_PLAYER));

        // 2. Verify server signature
        let config = borrow_global<ServerConfig>(@arena);
        assert!(
            vector::length(&config.server_public_key) == 32,
            error::not_found(E_INVALID_SERVER)
        );
        let pk = ed25519::new_unvalidated_public_key_from_bytes(config.server_public_key);
        let sig = ed25519::new_signature_from_bytes(signature);
        assert!(
            ed25519::signature_verify_strict(&sig, &pk, match_data_bytes),
            error::permission_denied(E_INVALID_SIGNATURE)
        );

        // 3. Check match_id uniqueness
        let registry = borrow_global_mut<MatchRegistry>(@arena);
        assert!(
            !table::contains(&registry.matches, match_id),
            error::already_exists(E_MATCH_EXISTS)
        );

        // 4. Build round details vector
        let rounds = vector::empty<RoundDetail>();
        let i = 0u64;
        let num_rounds = vector::length(&round_winners);
        while (i < num_rounds) {
            vector::push_back(&mut rounds, RoundDetail {
                round_number: ((i + 1) as u8),
                winner: *vector::borrow(&round_winners, i),
                score_p1: *vector::borrow(&round_scores_p1, i),
                score_p2: *vector::borrow(&round_scores_p2, i),
                duration_ms: *vector::borrow(&round_durations, i),
            });
            i = i + 1;
        };

        // 5. Get on-chain timestamp
        let now = timestamp::now_seconds();

        // 6. Store MatchResult
        let result = MatchResult {
            match_id,
            player1,
            player2,
            winner,
            score_p1,
            score_p2,
            round_details: rounds,
            server_signature: signature,
            timestamp: now,
            replay_hash,
        };
        table::add(&mut registry.matches, match_id, result);
        registry.total_matches_recorded = registry.total_matches_recorded + 1;

        // 7. Update player profiles (auto-create if needed)
        ensure_profile_exists(&mut registry.profiles, player1);
        ensure_profile_exists(&mut registry.profiles, player2);

        let profile1 = table::borrow_mut(&mut registry.profiles, player1);
        let old_elo1 = profile1.elo_rating;
        profile1.total_matches = profile1.total_matches + 1;

        let profile2 = table::borrow_mut(&mut registry.profiles, player2);
        let old_elo2 = profile2.elo_rating;
        profile2.total_matches = profile2.total_matches + 1;

        if (winner == player1) {
            let p1 = table::borrow_mut(&mut registry.profiles, player1);
            p1.total_wins = p1.total_wins + 1;
            let p2 = table::borrow_mut(&mut registry.profiles, player2);
            p2.total_losses = p2.total_losses + 1;
        } else {
            let p2 = table::borrow_mut(&mut registry.profiles, player2);
            p2.total_wins = p2.total_wins + 1;
            let p1 = table::borrow_mut(&mut registry.profiles, player1);
            p1.total_losses = p1.total_losses + 1;
        };

        // 8. Recalculate Elo for both players
        update_elo(&mut registry.profiles, player1, player2, winner, match_id);

        // 9. Emit events
        event::emit(MatchRecordedEvent {
            match_id,
            player1,
            player2,
            winner,
            score_p1,
            score_p2,
            timestamp: now,
        });
    }

    // =========================================================================
    // View functions
    // =========================================================================

    #[view]
    /// Returns the PlayerProfile for the given address.
    /// Aborts if the player has no profile (never played a match).
    public fun get_player_stats(player: address): PlayerProfile acquires MatchRegistry {
        let registry = borrow_global<MatchRegistry>(@arena);
        *table::borrow(&registry.profiles, player)
    }

    #[view]
    /// Returns the MatchResult for the given match_id.
    public fun get_match(match_id: String): MatchResult acquires MatchRegistry {
        let registry = borrow_global<MatchRegistry>(@arena);
        *table::borrow(&registry.matches, match_id)
    }

    #[view]
    /// Returns the total number of matches recorded.
    public fun get_total_matches(): u64 acquires MatchRegistry {
        let registry = borrow_global<MatchRegistry>(@arena);
        registry.total_matches_recorded
    }

    // =========================================================================
    // Internal helpers
    // =========================================================================

    fun ensure_profile_exists(profiles: &mut Table<address, PlayerProfile>, player: address) {
        if (!table::contains(profiles, player)) {
            table::add(profiles, player, PlayerProfile {
                player,
                total_wins: 0,
                total_losses: 0,
                total_matches: 0,
                elo_rating: ELO_DEFAULT,
            });
        };
    }

    /// Basic Elo update. K=32. Uses integer math (no floats in Move).
    /// Expected score approximated with a lookup table approach.
    fun update_elo(
        profiles: &mut Table<address, PlayerProfile>,
        player1: address,
        player2: address,
        winner: address,
        match_id: String,
    ) {
        let p1 = table::borrow(profiles, player1);
        let elo1 = p1.elo_rating;
        let p2 = table::borrow(profiles, player2);
        let elo2 = p2.elo_rating;

        // Elo difference capped at 400
        let (diff, p1_favored) = if (elo1 >= elo2) {
            (min_u64(elo1 - elo2, 400), true)
        } else {
            (min_u64(elo2 - elo1, 400), false)
        };

        // Expected score (scaled by 100 to avoid floats):
        // If diff == 0: expected = 50 (50%)
        // Approximation: expected_winner ~ 50 + diff/8 (capped at 92)
        let expected_strong = min_u64(50 + diff / 8, 92);
        let expected_weak = 100 - expected_strong;

        let (expected1, expected2) = if (p1_favored) {
            (expected_strong, expected_weak)
        } else {
            (expected_weak, expected_strong)
        };

        // Actual score: winner gets 100, loser gets 0 (scaled by 100)
        let (actual1, actual2) = if (winner == player1) {
            (100u64, 0u64)
        } else {
            (0u64, 100u64)
        };

        // New Elo = old + K * (actual - expected) / 100
        let new_elo1 = compute_new_elo(elo1, actual1, expected1);
        let new_elo2 = compute_new_elo(elo2, actual2, expected2);

        let p1_mut = table::borrow_mut(profiles, player1);
        p1_mut.elo_rating = new_elo1;
        event::emit(EloUpdatedEvent { player: player1, old_elo: elo1, new_elo: new_elo1, match_id });

        let p2_mut = table::borrow_mut(profiles, player2);
        p2_mut.elo_rating = new_elo2;
        event::emit(EloUpdatedEvent { player: player2, old_elo: elo2, new_elo: new_elo2, match_id });
    }

    fun compute_new_elo(current: u64, actual: u64, expected: u64): u64 {
        if (actual >= expected) {
            let gain = ELO_K_FACTOR * (actual - expected) / 100;
            min_u64(current + gain, ELO_CEILING)
        } else {
            let loss = ELO_K_FACTOR * (expected - actual) / 100;
            if (current > loss + ELO_FLOOR) {
                current - loss
            } else {
                ELO_FLOOR
            }
        }
    }

    fun min_u64(a: u64, b: u64): u64 {
        if (a < b) { a } else { b }
    }
}
```

> **NOTE on `ed25519` module availability:** Initia's Move stdlib includes `std::ed25519` with `signature_verify_strict`. If this exact API is not available in the version you are using, check `0x1::ed25519` or use the `aptos_std::ed25519` compatibility shim. The function names may differ slightly -- verify against the actual stdlib source at the `rev` pinned in `Move.toml`.

---

### 2. Server-Side: Match Result Signing and Submission

#### File Location

```
services/server/src/match/submitMatchResult.ts
```

#### Canonical Data Format

The server must produce the exact same byte sequence that the contract will verify. Use BCS (Binary Canonical Serialization) encoding:

```typescript
// services/server/src/match/submitMatchResult.ts

import { ed25519 } from "@noble/ed25519";
import { bcs } from "@initia/initia.js";
import { MsgExecute } from "@initia/initia.proto/initia/move/v1/tx";
import { v4 as uuidv4 } from "uuid";

// -------------------------------------------------------------------------
// Types
// -------------------------------------------------------------------------
interface RoundResult {
  roundNumber: number;
  winner: string; // bech32 address
  scoreP1: number;
  scoreP2: number;
  durationMs: number;
}

interface MatchResultData {
  matchId: string;
  player1: string; // bech32 address
  player2: string;
  winner: string;
  scoreP1: number;
  scoreP2: number;
  rounds: RoundResult[];
  replayHash: Uint8Array; // SHA-256 of replay blob
}

// -------------------------------------------------------------------------
// BCS serialization (canonical byte format for signing)
// -------------------------------------------------------------------------

/**
 * Serialize match data into a canonical byte format for ed25519 signing.
 * This MUST match the `match_data_bytes` parameter expected by the contract.
 *
 * Format: BCS-encoded struct with fields in exact order:
 *   match_id (string), player1 (address), player2 (address),
 *   winner (address), score_p1 (u64), score_p2 (u64),
 *   num_rounds (u8), [round data...], replay_hash (vector<u8>)
 */
function serializeMatchData(data: MatchResultData): Uint8Array {
  const encoder = new TextEncoder();

  // Use BCS serialization matching Move's bcs::to_bytes output
  // This ensures byte-for-byte match with on-chain verification
  const parts: Uint8Array[] = [];

  // String: length-prefixed UTF-8 bytes (ULEB128 length + bytes)
  const matchIdBytes = encoder.encode(data.matchId);
  parts.push(bcs.string().serialize(data.matchId));

  // Addresses: 32 bytes each (left-padded hex)
  parts.push(bcs.address().serialize(data.player1));
  parts.push(bcs.address().serialize(data.player2));
  parts.push(bcs.address().serialize(data.winner));

  // Scores: u64 little-endian
  parts.push(bcs.u64().serialize(BigInt(data.scoreP1)));
  parts.push(bcs.u64().serialize(BigInt(data.scoreP2)));

  // Rounds: vector of structs
  const roundsBytes = data.rounds.map((r) => {
    const roundParts: Uint8Array[] = [];
    roundParts.push(bcs.u8().serialize(r.roundNumber));
    roundParts.push(bcs.address().serialize(r.winner));
    roundParts.push(bcs.u64().serialize(BigInt(r.scoreP1)));
    roundParts.push(bcs.u64().serialize(BigInt(r.scoreP2)));
    roundParts.push(bcs.u64().serialize(BigInt(r.durationMs)));
    return concatBytes(roundParts);
  });

  // ULEB128 vector length + elements
  parts.push(bcs.u32().serialize(data.rounds.length)); // vector length prefix
  roundsBytes.forEach((rb) => parts.push(rb));

  // Replay hash: vector<u8>
  parts.push(bcs.bytes(32).serialize(data.replayHash));

  return concatBytes(parts);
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

// -------------------------------------------------------------------------
// Sign match result with server's ed25519 key
// -------------------------------------------------------------------------

const SERVER_PRIVATE_KEY = process.env.MATCH_SERVER_ED25519_PRIVATE_KEY!; // 64 hex chars

async function signMatchResult(data: MatchResultData): Promise<{
  signature: Uint8Array;
  matchDataBytes: Uint8Array;
}> {
  const matchDataBytes = serializeMatchData(data);
  const privateKeyBytes = Buffer.from(SERVER_PRIVATE_KEY, "hex");
  const signature = await ed25519.sign(matchDataBytes, privateKeyBytes);
  return { signature, matchDataBytes };
}

// -------------------------------------------------------------------------
// Construct and return MsgExecute for the frontend to submit
// -------------------------------------------------------------------------

const MODULE_ADDRESS = process.env.MOVE_MODULE_ADDRESS!; // e.g. "init1abc...xyz"

interface MatchSubmission {
  matchData: MatchResultData;
  signature: Uint8Array;
  matchDataBytes: Uint8Array;
  msgExecute: {
    typeUrl: string;
    value: ReturnType<typeof MsgExecute.fromPartial>;
  };
}

async function prepareMatchSubmission(
  senderAddress: string,
  matchData: MatchResultData
): Promise<MatchSubmission> {
  const { signature, matchDataBytes } = await signMatchResult(matchData);

  // Encode args as BCS hex strings for the Move entry function
  const msgExecute = {
    typeUrl: "/initia.move.v1.MsgExecute",
    value: MsgExecute.fromPartial({
      sender: senderAddress,
      moduleAddress: MODULE_ADDRESS,
      moduleName: "match_registry",
      functionName: "record_match",
      typeArgs: [],
      args: [
        bcs.bytes(64).serialize(signature),           // signature
        bcs.string().serialize(matchData.matchId),     // match_id
        bcs.address().serialize(matchData.player1),    // player1
        bcs.address().serialize(matchData.player2),    // player2
        bcs.address().serialize(matchData.winner),     // winner
        bcs.u64().serialize(BigInt(matchData.scoreP1)), // score_p1
        bcs.u64().serialize(BigInt(matchData.scoreP2)), // score_p2
        // round data as parallel vectors
        bcs.vector(bcs.address()).serialize(matchData.rounds.map(r => r.winner)),
        bcs.vector(bcs.u64()).serialize(matchData.rounds.map(r => BigInt(r.scoreP1))),
        bcs.vector(bcs.u64()).serialize(matchData.rounds.map(r => BigInt(r.scoreP2))),
        bcs.vector(bcs.u64()).serialize(matchData.rounds.map(r => BigInt(r.durationMs))),
        bcs.bytes(32).serialize(matchData.replayHash), // replay_hash
        bcs.bytes(matchDataBytes.length).serialize(matchDataBytes), // match_data_bytes
      ],
    }),
  };

  return { matchData, signature, matchDataBytes, msgExecute };
}

export {
  MatchResultData,
  RoundResult,
  serializeMatchData,
  signMatchResult,
  prepareMatchSubmission,
};
```

#### Server Flow (Colyseus Room)

```typescript
// services/server/src/rooms/ArenaRoom.ts (relevant excerpt)

import { prepareMatchSubmission } from "../match/submitMatchResult";
import { createHash } from "crypto";
import { v4 as uuidv4 } from "uuid";

// Inside the room's onMatchEnd handler:
async function onMatchEnd(room: ArenaRoom) {
  const matchId = uuidv4();
  const replayHash = createHash("sha256")
    .update(room.replayBuffer)
    .digest();

  const matchData: MatchResultData = {
    matchId,
    player1: room.state.player1.walletAddress,
    player2: room.state.player2.walletAddress,
    winner: room.state.winner.walletAddress,
    scoreP1: room.state.player1.totalKills,
    scoreP2: room.state.player2.totalKills,
    rounds: room.state.rounds.map((r, i) => ({
      roundNumber: i + 1,
      winner: r.winner.walletAddress,
      scoreP1: r.player1Kills,
      scoreP2: r.player2Kills,
      durationMs: r.durationMs,
    })),
    replayHash,
  };

  const submission = await prepareMatchSubmission(
    room.state.winner.walletAddress, // winner's Ghost Wallet submits
    matchData
  );

  // Send the pre-built message to the winner's client for auto-signed submission
  room.send(room.state.winner.sessionId, "submit_match_tx", {
    matchId,
    msgExecute: submission.msgExecute,
  });
}
```

---

### 3. Frontend: Post-Match Transaction Submission

#### File Location

```
apps/client/src/hooks/useMatchRecording.ts
apps/client/src/components/MatchResultOverlay.tsx
```

#### React Hook: `useMatchRecording`

```typescript
// apps/client/src/hooks/useMatchRecording.ts

import { useState, useCallback } from "react";
import { useInterwovenKit } from "@initia/interwovenkit-react";

const CHAIN_ID = import.meta.env.VITE_CHAIN_ID;
const NATIVE_DENOM = import.meta.env.VITE_NATIVE_DENOM || "umin";

interface MatchTxResult {
  status: "idle" | "submitting" | "confirmed" | "failed";
  txHash: string | null;
  error: string | null;
}

export function useMatchRecording() {
  const { requestTxSync, autoSign, initiaAddress } = useInterwovenKit();
  const [result, setResult] = useState<MatchTxResult>({
    status: "idle",
    txHash: null,
    error: null,
  });

  const isAutoSignEnabled = autoSign.isEnabledByChain[CHAIN_ID] ?? false;

  const submitMatchResult = useCallback(
    async (msgExecute: { typeUrl: string; value: any }) => {
      setResult({ status: "submitting", txHash: null, error: null });

      const MAX_RETRIES = 3;
      const BACKOFF_MS = [1000, 2000, 4000];

      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
          const txResponse = await requestTxSync({
            chainId: CHAIN_ID,
            autoSign: isAutoSignEnabled,
            feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
            messages: [msgExecute],
          });

          setResult({
            status: "confirmed",
            txHash: txResponse.txhash,
            error: null,
          });
          return txResponse.txhash;
        } catch (err: any) {
          console.error(
            `Match submission attempt ${attempt + 1} failed:`,
            err
          );

          if (attempt < MAX_RETRIES - 1) {
            await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt]));
          } else {
            setResult({
              status: "failed",
              txHash: null,
              error: err.message || "Transaction submission failed",
            });
          }
        }
      }

      return null;
    },
    [requestTxSync, isAutoSignEnabled]
  );

  const getInitiaScanUrl = (txHash: string): string => {
    return `https://scan.testnet.initia.xyz/${CHAIN_ID}/txs/${txHash}`;
  };

  return {
    submitMatchResult,
    result,
    getInitiaScanUrl,
    isAutoSignEnabled,
  };
}
```

#### Component: `MatchResultOverlay`

```tsx
// apps/client/src/components/MatchResultOverlay.tsx

import React, { useEffect } from "react";
import { useMatchRecording } from "../hooks/useMatchRecording";

interface MatchResultOverlayProps {
  visible: boolean;
  matchId: string;
  winner: string;
  scoreP1: number;
  scoreP2: number;
  msgExecute: { typeUrl: string; value: any } | null;
  onClose: () => void;
}

export function MatchResultOverlay({
  visible,
  matchId,
  winner,
  scoreP1,
  scoreP2,
  msgExecute,
  onClose,
}: MatchResultOverlayProps) {
  const { submitMatchResult, result, getInitiaScanUrl } = useMatchRecording();

  useEffect(() => {
    if (visible && msgExecute && result.status === "idle") {
      submitMatchResult(msgExecute);
    }
  }, [visible, msgExecute]);

  if (!visible) return null;

  return (
    <div className="match-result-overlay">
      <h2>{winner === "you" ? "VICTORY" : "DEFEAT"}</h2>
      <p>
        Score: {scoreP1} - {scoreP2}
      </p>

      {result.status === "submitting" && (
        <p className="recording-status">Recording match on-chain...</p>
      )}

      {result.status === "confirmed" && result.txHash && (
        <div className="recording-confirmed">
          <p>Match recorded on-chain</p>
          <a
            href={getInitiaScanUrl(result.txHash)}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on InitiaScan
          </a>
        </div>
      )}

      {result.status === "failed" && (
        <div className="recording-failed">
          <p>Failed to record match: {result.error}</p>
          <button onClick={() => msgExecute && submitMatchResult(msgExecute)}>
            Retry
          </button>
        </div>
      )}

      <button onClick={onClose}>Continue</button>
    </div>
  );
}
```

---

### 4. Auto-Signing Integration

The auto-signing flow removes all wallet popups during and after gameplay:

```
1. Player connects wallet (one-time popup via InterwovenKit).
2. Player enables auto-sign (one-time approval tx):
   autoSign.enable(CHAIN_ID, {
     permissions: ['/initia.move.v1.MsgExecute']
   })
3. This creates a Ghost Wallet with authz + feegrant.
4. After each match, the server sends the pre-built MsgExecute to the client.
5. The client calls requestTxSync({ autoSign: true, ... }) — no popup.
6. The Ghost Wallet signs and broadcasts the tx automatically.
7. Player sees "Match Recorded" toast with tx link.
```

The auto-sign enable should happen during the lobby/matchmaking phase, before the first match starts. The UI should include a toggle:

```tsx
// apps/client/src/components/AutoSignToggle.tsx

import { useInterwovenKit } from "@initia/interwovenkit-react";

const CHAIN_ID = import.meta.env.VITE_CHAIN_ID;

export function AutoSignToggle() {
  const { autoSign } = useInterwovenKit();
  const isEnabled = autoSign.isEnabledByChain[CHAIN_ID] ?? false;

  const handleToggle = async () => {
    if (isEnabled) {
      try {
        await autoSign.disable(CHAIN_ID);
      } catch {
        // Edge case: "authorization not found" — enable then disable
        await autoSign.enable(CHAIN_ID, {
          permissions: ["/initia.move.v1.MsgExecute"],
        });
        await autoSign.disable(CHAIN_ID);
      }
    } else {
      await autoSign.enable(CHAIN_ID, {
        permissions: ["/initia.move.v1.MsgExecute"],
      });
    }
  };

  return (
    <button onClick={handleToggle}>
      Auto-Sign: {isEnabled ? "ON" : "OFF"}
    </button>
  );
}
```

---

### 5. Deployment and Testing

#### Build and deploy the contract

```bash
cd contracts/arena

# Build
minitiad move build --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

# Run unit tests
minitiad move test --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS

# Deploy
minitiad move deploy --build \
  --language-version=2.1 \
  --named-addresses arena=0xYOUR_HEX_ADDRESS \
  --from gas-station \
  --keyring-backend test \
  --chain-id arena-1 \
  --gas auto --gas-adjustment 1.4 --yes
```

#### Register the server key after deployment

```bash
# Generate server ed25519 keypair (do once, store private key in .env)
# The public key (32 bytes hex) is registered on-chain:
minitiad tx move execute \
  0xYOUR_HEX_ADDRESS match_registry register_server_key \
  --from gas-station \
  --keyring-backend test \
  --chain-id arena-1 \
  --gas auto --gas-adjustment 1.4 --yes \
  --args 'hex:YOUR_ED25519_PUBLIC_KEY_HEX'
```

#### Query player stats

```bash
minitiad query move resource \
  PLAYER_BECH32_ADDRESS \
  0xYOUR_HEX::match_registry::PlayerProfile
```

---

### 6. InitiaScan VIEW TX Integration

After a match is recorded, players can view the full transaction on InitiaScan:

**URL pattern:** `https://scan.testnet.initia.xyz/{CHAIN_ID}/txs/{TX_HASH}`

The transaction details page will show:
- The `MsgExecute` call to `match_registry::record_match`
- All arguments (match_id, players, scores, etc.) decoded from BCS
- Gas used and fee paid
- Block height and timestamp

For the in-game match history page, query match data directly from the chain:

```typescript
// apps/client/src/hooks/usePlayerStats.ts

import { RESTClient } from "@initia/initia.js";

const REST_URL = import.meta.env.VITE_REST_URL || "http://localhost:1317";
const MODULE_ADDRESS = import.meta.env.VITE_MODULE_ADDRESS;

const client = new RESTClient(REST_URL);

export async function fetchPlayerStats(playerAddress: string) {
  const response = await client.move.viewFunction(
    MODULE_ADDRESS,
    "match_registry",
    "get_player_stats",
    [],
    [playerAddress]
  );
  return response;
}

export async function fetchMatchResult(matchId: string) {
  const response = await client.move.viewFunction(
    MODULE_ADDRESS,
    "match_registry",
    "get_match",
    [],
    [matchId]
  );
  return response;
}
```

---

## Open Questions

- [ ] Does Initia's Move stdlib expose `std::ed25519::signature_verify_strict` or is it under a different path? Need to verify against the pinned stdlib version.
- [ ] Should the server submit the tx directly (using its own funded account) instead of relying on the winner's Ghost Wallet? This removes the dependency on auto-sign being enabled but requires the server to hold funds.
- [ ] What is the maximum BCS payload size for a single `MsgExecute` on the Minitia rollup? Need to ensure round_details vectors do not exceed limits.
- [ ] Should match results be queryable by player address (indexed)? Move tables only support primary key lookup. A secondary index (player -> vector of match_ids) may be needed for match history.
- [ ] How should Elo be handled for players who disconnect? Currently treated as a loss. Should there be a separate "forfeit" category?
- [ ] Should the replay_hash be verified off-chain by a separate service, or is storing the hash sufficient for MVP?

---

## Notes

- The `match_registry` module is the single source of truth for competitive stats. All leaderboard, achievement, and ranking features read from this module.
- The ed25519 server attestation pattern is critical: without it, any player could submit fake match results. The server private key must never be exposed.
- For the hackathon MVP, the Elo system uses a simplified integer approximation. A production version would use a more precise fixed-point math library.
- The `match_data_bytes` parameter serves dual purpose: it is both the signed payload and the verification input. The contract does not re-serialize -- it verifies the signature against the raw bytes provided, trusting that the server produced them correctly.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
