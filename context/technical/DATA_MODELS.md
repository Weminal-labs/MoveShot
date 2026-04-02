# MoveShot Data Models

> Complete data model reference for all on-chain and off-chain entities in MoveShot.
> A developer should be able to build the entire data layer from this document alone.
>
> Last updated: 2026-04-02

---

## Table of Contents

1. [On-Chain Entities (Move Structs)](#on-chain-entities-move-structs)
2. [Off-Chain Entities (Server/Sim State)](#off-chain-entities-serversim-state)
3. [Entity Relationships](#entity-relationships)
4. [Enumerations and Constants](#enumerations-and-constants)
5. [Conventions](#conventions)
6. [Serialization Formats](#serialization-formats)

---

## On-Chain Entities (Move Structs)

All on-chain structs are Move resources deployed to the Minitia rollup. They use Initia's object model for NFTs and standard Move resource patterns for singletons and profiles.

### GameConfig

Singleton resource stored on the module deployer's account. Controls global parameters.

```move
module arena::game_config {

    struct GameConfig has key {
        /// Admin address with update permissions
        admin: address,
        /// ed25519 public key of the authorized game server
        /// Used to verify match result signatures on-chain
        server_public_key: vector<u8>,
        /// Global match counter (monotonically increasing)
        match_count: u64,
        /// Current competitive season number
        /// Season resets clear leaderboard rankings but preserve NFT stats
        season: u64,
    }

    // View functions
    public fun get_config(): GameConfig;
    public fun get_server_public_key(): vector<u8>;
    public fun get_current_season(): u64;

    // Admin-only mutations
    public entry fun update_server_key(admin: &signer, new_key: vector<u8>);
    public entry fun increment_season(admin: &signer);
    public entry fun transfer_admin(admin: &signer, new_admin: address);
}
```

| Field | Type | Description |
|---|---|---|
| `admin` | `address` | Account with admin privileges. Can rotate server key and manage seasons. |
| `server_public_key` | `vector<u8>` | 32-byte ed25519 public key. Match results must be signed by the corresponding private key. |
| `match_count` | `u64` | Total matches recorded across all seasons. Used for analytics and match_id generation. |
| `season` | `u64` | Current season number, starting at 1. Incrementing resets ELO rankings. |

---

### MatchResult

Stored as an individual resource per match. Created by `match_registry::record_match()` after server signature verification.

```move
module arena::match_registry {

    struct MatchResult has key, store {
        /// Unique match identifier (UUID v4 string, e.g., "a1b2c3d4-...")
        match_id: String,
        /// Address of player 1
        player1: address,
        /// Address of player 2
        player2: address,
        /// Address of the match winner
        winner: address,
        /// Match score as [player1_rounds_won, player2_rounds_won]
        /// e.g., [2, 1] means player1 won 2 rounds, player2 won 1
        score: vector<u8>,
        /// Detailed per-round results
        round_results: vector<RoundResult>,
        /// ed25519 signature of the match result payload
        /// Verified against GameConfig.server_public_key before storage
        server_signature: vector<u8>,
        /// SHA-256 hash of the full replay data (input log)
        /// Enables off-chain replay verification against on-chain record
        replay_hash: vector<u8>,
        /// Unix timestamp (seconds) when the match concluded
        timestamp: u64,
        /// Whether this match counts toward ranked ELO ratings
        ranked: bool,
    }

    struct RoundResult has store, copy, drop {
        /// Round number within the match (1, 2, or 3)
        round_number: u8,
        /// Address of the round winner
        winner: address,
        /// Duration of the round in simulation ticks (max 1800 = 30 seconds)
        duration_ticks: u64,
        /// Weapon type that scored the final kill
        /// Values: "pistol", "shotgun", "sniper", "rocket", "smg", "arena" (wall kill)
        kill_weapon: String,
    }

    /// Emitted when a match is recorded
    struct MatchRecorded has drop, store {
        match_id: String,
        winner: address,
        player1: address,
        player2: address,
        season: u64,
    }

    // Entry functions
    public entry fun record_match(
        server: &signer,
        match_id: String,
        player1: address,
        player2: address,
        winner: address,
        score: vector<u8>,
        round_results: vector<RoundResult>,
        server_signature: vector<u8>,
        replay_hash: vector<u8>,
        ranked: bool,
    );

    // View functions
    public fun get_match(match_id: String): MatchResult;
    public fun get_player_matches(player: address, limit: u64, offset: u64): vector<MatchResult>;
    public fun get_match_count(): u64;
}
```

| Field | Type | Size | Description |
|---|---|---|---|
| `match_id` | `String` | 36 chars | UUID v4 format: `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx` |
| `player1` | `address` | 32 bytes | First player's Initia address |
| `player2` | `address` | 32 bytes | Second player's Initia address |
| `winner` | `address` | 32 bytes | Must be either `player1` or `player2` |
| `score` | `vector<u8>` | 2 bytes | Always length 2. Values 0-3 each. Sum is 2 or 3. |
| `round_results` | `vector<RoundResult>` | 2-3 entries | One per round played. Length matches sum of score. |
| `server_signature` | `vector<u8>` | 64 bytes | ed25519 signature over canonical payload |
| `replay_hash` | `vector<u8>` | 32 bytes | SHA-256 of serialized input log |
| `timestamp` | `u64` | 8 bytes | Unix seconds. Set by server at match conclusion. |
| `ranked` | `bool` | 1 byte | If true, ELO ratings are updated |

**Signature verification payload** (concatenated before SHA-256, then ed25519 sign):
```
match_id_bytes || player1_bytes || player2_bytes || winner_bytes ||
score_bytes || round_results_serialized || replay_hash
```

---

### PlayerProfile

One per player address. Created on first match or explicit registration.

```move
module arena::player_profile {

    struct PlayerProfile has key {
        /// Player's on-chain address
        player: address,
        /// Display name (1-20 characters, alphanumeric + underscore)
        username: String,
        /// Total matches played (wins + losses)
        total_matches: u64,
        /// Total matches won
        wins: u64,
        /// Total matches lost
        losses: u64,
        /// ELO rating (starting value: 1000, min: 0, max: 5000)
        /// Updated after ranked matches using standard ELO formula (K=32)
        elo_rating: u64,
        /// Currently equipped character skin NFT (None = default skin)
        equipped_character_skin: Option<object::ObjectID>,
        /// Currently equipped weapon skin NFTs per weapon slot
        /// Index matches WeaponType enum: [Pistol, Shotgun, Sniper, Rocket, SMG]
        /// None = default appearance for that weapon
        equipped_weapons: vector<Option<object::ObjectID>>,
        /// Achievement badge NFTs earned by the player
        achievement_badges: vector<object::ObjectID>,
        /// Unix timestamp of profile creation
        created_at: u64,
    }

    // Entry functions
    public entry fun create_profile(player: &signer, username: String);
    public entry fun update_username(player: &signer, new_username: String);
    public entry fun equip_weapon(player: &signer, weapon_object_id: object::ObjectID, slot: u8);
    public entry fun unequip_weapon(player: &signer, slot: u8);
    public entry fun equip_character_skin(player: &signer, skin_object_id: object::ObjectID);
    public entry fun unequip_character_skin(player: &signer);

    // Called by match_registry after match recording (friend function)
    public(friend) fun update_stats(
        player: address,
        won: bool,
        elo_change: i64,
    );

    // View functions
    public fun get_profile(player: address): PlayerProfile;
    public fun get_leaderboard(limit: u64, offset: u64): vector<PlayerProfile>;
    public fun get_elo(player: address): u64;
}
```

| Field | Type | Default | Description |
|---|---|---|---|
| `player` | `address` | -- | Immutable. Set at creation. |
| `username` | `String` | -- | Unique across all profiles. 1-20 chars. |
| `total_matches` | `u64` | 0 | Incremented after every completed match. |
| `wins` | `u64` | 0 | Incremented when `winner == player`. |
| `losses` | `u64` | 0 | Incremented when `winner != player`. |
| `elo_rating` | `u64` | 1000 | Standard ELO. K-factor=32. Floor=0, Ceiling=5000. |
| `equipped_character_skin` | `Option<ObjectID>` | `None` | Must reference a CosmeticNFT of type `CharacterSkin` owned by player. |
| `equipped_weapons` | `vector<Option<ObjectID>>` | `[None; 5]` | Length always 5. Each must reference a WeaponNFT of matching `weapon_type`. |
| `achievement_badges` | `vector<ObjectID>` | `[]` | Append-only. Each must reference a CosmeticNFT of type `Badge`. |
| `created_at` | `u64` | -- | Set once at creation. Unix seconds. |

**ELO calculation:**
```
Expected score: E = 1 / (1 + 10^((opponent_elo - player_elo) / 400))
New rating:     R' = R + K * (S - E)
Where:          S = 1.0 (win) or 0.0 (loss), K = 32
```

---

### WeaponNFT

Move Object-based NFT. Each instance is a unique on-chain object with its own address.

```move
module arena::weapon_nft {

    struct WeaponNFT has key, store {
        /// Weapon class (maps to WeaponType enum)
        /// 0=Pistol, 1=Shotgun, 2=Sniper, 3=Rocket, 4=SMG
        weapon_type: u8,
        /// Visual skin identifier (e.g., "dragon_sniper", "neon_pistol")
        /// Maps to client-side sprite assets
        skin_id: String,
        /// Rarity tier: 0=Common, 1=Uncommon, 2=Rare, 3=Epic, 4=Legendary
        rarity: u8,
        /// Display name (e.g., "Dragon's Breath Sniper")
        name: String,
        /// Flavor text description
        description: String,
        /// Total matches where this weapon was equipped by its owner
        matches_used: u64,
        /// Total kills scored with this weapon across all matches
        kills_with: u64,
        /// Unix timestamp of minting
        minted_at: u64,
    }

    /// Emitted on mint
    struct WeaponMinted has drop, store {
        object_id: object::ObjectID,
        owner: address,
        weapon_type: u8,
        rarity: u8,
    }

    // Entry functions (server-only minting)
    public entry fun mint(
        server: &signer,
        recipient: address,
        weapon_type: u8,
        skin_id: String,
        rarity: u8,
        name: String,
        description: String,
    );

    // Called by match_registry after match recording (friend function)
    public(friend) fun update_stats(
        object_id: object::ObjectID,
        matches_increment: u64,
        kills_increment: u64,
    );

    // Standard transfer
    public entry fun transfer(owner: &signer, object_id: object::ObjectID, recipient: address);

    // View functions
    public fun get_weapon(object_id: object::ObjectID): WeaponNFT;
    public fun get_player_weapons(owner: address): vector<WeaponNFT>;
}
```

| Field | Type | Mutable | Description |
|---|---|---|---|
| `weapon_type` | `u8` | No | Immutable after mint. Must be 0-4. |
| `skin_id` | `String` | No | Immutable after mint. References asset catalog. |
| `rarity` | `u8` | No | Immutable after mint. Must be 0-4. |
| `name` | `String` | No | Immutable after mint. Max 50 chars. |
| `description` | `String` | No | Immutable after mint. Max 200 chars. |
| `matches_used` | `u64` | Yes | Incremented by `update_stats()`. |
| `kills_with` | `u64` | Yes | Incremented by `update_stats()`. |
| `minted_at` | `u64` | No | Set at mint time. Unix seconds. |

**Rarity drop probabilities (server-side, per match reward):**
```
Common:     60%
Uncommon:   25%
Rare:       10%
Epic:        4%
Legendary:   1%
```

---

### CosmeticNFT

Move Object-based NFT for visual-only items. No gameplay impact.

```move
module arena::cosmetic_nft {

    struct CosmeticNFT has key, store {
        /// Cosmetic category
        /// 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title, 4=Badge
        cosmetic_type: u8,
        /// Unique item identifier within its category (e.g., "cyber_warrior", "victory_dance")
        /// Maps to client-side asset catalog
        item_id: String,
        /// Display name (e.g., "Cyber Warrior Skin")
        name: String,
        /// Flavor text description
        description: String,
        /// Rarity tier: 0=Common, 1=Uncommon, 2=Rare, 3=Epic, 4=Legendary
        rarity: u8,
        /// Number of times this cosmetic has been actively equipped in a match
        times_equipped: u64,
        /// Unix timestamp of minting
        minted_at: u64,
    }

    /// Emitted on mint
    struct CosmeticMinted has drop, store {
        object_id: object::ObjectID,
        owner: address,
        cosmetic_type: u8,
        rarity: u8,
    }

    // Entry functions (server-only minting)
    public entry fun mint(
        server: &signer,
        recipient: address,
        cosmetic_type: u8,
        item_id: String,
        name: String,
        description: String,
        rarity: u8,
    );

    // Called by match_registry (friend function)
    public(friend) fun increment_equipped(object_id: object::ObjectID);

    // Standard transfer
    public entry fun transfer(owner: &signer, object_id: object::ObjectID, recipient: address);

    // View functions
    public fun get_cosmetic(object_id: object::ObjectID): CosmeticNFT;
    public fun get_player_cosmetics(owner: address): vector<CosmeticNFT>;
    public fun get_player_cosmetics_by_type(owner: address, cosmetic_type: u8): vector<CosmeticNFT>;
}
```

| Field | Type | Mutable | Description |
|---|---|---|---|
| `cosmetic_type` | `u8` | No | Immutable. Must be 0-4. Determines equip slot. |
| `item_id` | `String` | No | Immutable. Unique within cosmetic_type. Max 50 chars. |
| `name` | `String` | No | Immutable. Max 50 chars. |
| `description` | `String` | No | Immutable. Max 200 chars. |
| `rarity` | `u8` | No | Immutable. Must be 0-4. |
| `times_equipped` | `u64` | Yes | Incremented each match the item is equipped. |
| `minted_at` | `u64` | No | Set at mint time. Unix seconds. |

---

## Off-Chain Entities (Server/Sim State)

These TypeScript types exist in `packages/sim/` (shared) and `services/server/` (server-only). They live exclusively in memory during matches and are never persisted to a database -- only match outcomes are persisted on-chain.

### GameState (packages/sim/src/state.ts)

The root state object for a single match. Passed through `simulateTick()` each frame.

```typescript
interface GameState {
  /** Current simulation tick. Starts at 0 for round start, -180 for countdown. */
  tick: number;

  /** Map of session ID -> player state. Always exactly 2 entries during a match. */
  players: Map<string, PlayerState>;

  /** All active projectiles in the arena. */
  projectiles: Projectile[];

  /** All weapon pickup points on the map. */
  pickups: WeaponPickup[];

  /** Arena boundary state (walls closing). */
  arena: ArenaState;

  /** Current round number (1, 2, or 3). */
  round: number;

  /** Current match phase. */
  phase: 'countdown' | 'playing' | 'round_end' | 'match_end';

  /** Score per player. Key is session ID, value is rounds won. */
  scores: Map<string, number>;

  /** Seeded PRNG state for deterministic randomness. */
  rngState: number;

  /** Match configuration (frozen at match start). */
  config: MatchConfig;
}

interface MatchConfig {
  /** Arena width in pixels. Default: 1280 */
  arenaWidth: number;
  /** Arena height in pixels. Default: 720 */
  arenaHeight: number;
  /** Tick when walls begin closing. Default: 1200 (20 seconds) */
  shrinkStartTick: number;
  /** Maximum round duration in ticks. Default: 1800 (30 seconds) */
  maxRoundTicks: number;
  /** Wall closure speed in pixels/tick. Default: 0.5 */
  wallSpeed: number;
  /** Rounds needed to win match. Default: 2 (best of 3) */
  roundsToWin: number;
  /** PRNG seed derived from match_id. */
  seed: number;
}
```

---

### PlayerState (packages/sim/src/state.ts)

Per-player state updated every tick.

```typescript
interface PlayerState {
  /** Player's session ID (Colyseus session ID, not blockchain address). */
  id: string;

  /** Player's blockchain address (for on-chain recording). */
  address: string;

  /** Horizontal position in pixels (left edge of AABB). */
  x: number;

  /** Vertical position in pixels (top edge of AABB). */
  y: number;

  /** Horizontal velocity in pixels/tick. Positive = right. */
  vx: number;

  /** Vertical velocity in pixels/tick. Positive = down. */
  vy: number;

  /** Current health points. Max 100. Death at 0. */
  hp: number;

  /** Currently held weapon type. */
  weapon: WeaponType;

  /** Remaining ammo for current weapon. -1 = infinite (Pistol). */
  ammo: number;

  /** Facing direction. Determines projectile spawn side and sprite flip. */
  facing: 'left' | 'right';

  /** Whether the player is standing on a surface. */
  grounded: boolean;

  /** Remaining jumps before needing to land. Max 2 (double jump). */
  jumpsRemaining: number;

  /** Weapon cooldown in ticks. Player cannot shoot while > 0. Decrements each tick. */
  cooldown: number;

  /** Invincibility frames remaining. Player takes no damage while > 0. Set to 10 at spawn. */
  invincibility: number;

  /** Whether the player is alive this round. */
  alive: boolean;

  /** Spawn position (used for round reset). */
  spawnX: number;
  spawnY: number;
}
```

**PlayerState bounds and constraints:**

| Field | Min | Max | Reset Per Round |
|---|---|---|---|
| `x` | `arena.leftWall` | `arena.rightWall - 24` | Yes (to spawnX) |
| `y` | `0` | `arena.height - 32` | Yes (to spawnY) |
| `vx` | `-4.0` | `4.0` | Yes (to 0) |
| `vy` | `-10.0` | `12.0` | Yes (to 0) |
| `hp` | `0` | `100` | Yes (to 100) |
| `ammo` | `-1` | per weapon max | Yes (to -1, Pistol) |
| `jumpsRemaining` | `0` | `2` | Yes (to 2) |
| `cooldown` | `0` | per weapon RoF | Yes (to 0) |
| `invincibility` | `0` | `10` | Yes (to 10) |

---

### Projectile (packages/sim/src/state.ts)

Represents a bullet, pellet, rocket, or other fired projectile.

```typescript
interface Projectile {
  /** Unique ID within the match. Monotonically increasing counter. */
  id: number;

  /** Horizontal position in pixels. */
  x: number;

  /** Vertical position in pixels. */
  y: number;

  /** Horizontal velocity in pixels/tick. */
  vx: number;

  /** Vertical velocity in pixels/tick. */
  vy: number;

  /** Session ID of the player who fired this projectile. */
  owner: string;

  /** Weapon type that created this projectile. Determines damage and behavior. */
  weaponType: WeaponType;

  /** Damage dealt on hit. */
  damage: number;

  /** Time-to-live in ticks. Projectile is removed when TTL reaches 0. */
  ttl: number;

  /** AABB width for collision detection. Default: 4 for bullets, 8 for rockets. */
  width: number;

  /** AABB height for collision detection. Default: 4 for bullets, 8 for rockets. */
  height: number;
}
```

**Projectile creation per weapon:**

| Weapon | Projectiles/Shot | Damage Each | Speed (px/tick) | Spread (deg) | TTL (ticks) | Size (px) |
|---|---|---|---|---|---|---|
| Pistol | 1 | 20 | 12 | 0 | 60 | 4x4 |
| Shotgun | 5 | 8 | 10 | -15 to +15 | 30 | 3x3 |
| Sniper | 1 | 80 | 25 | 0 | 120 | 2x6 |
| Rocket | 1 | 60 | 6 | 0 | 90 | 8x8 |
| SMG | 1 | 12 | 14 | -5 to +5 | 45 | 3x3 |

**Rocket special behavior:** On hit or TTL expiry, deals splash damage in a 48-pixel radius. Splash damage = `60 * (1 - distance/48)`.

---

### WeaponPickup (packages/sim/src/state.ts)

Fixed spawn points on the map where weapons appear.

```typescript
interface WeaponPickup {
  /** Unique ID (0-4, matching the 5 spawn points). */
  id: number;

  /** Fixed X position of the pickup. */
  x: number;

  /** Fixed Y position of the pickup. */
  y: number;

  /** Weapon type available at this spawn point. */
  weaponType: WeaponType;

  /** Whether the pickup is currently available to collect. */
  active: boolean;

  /**
   * Ticks remaining until this pickup respawns.
   * Set to 300 (5 seconds) when collected. Decrements each tick.
   * Pickup becomes active again when timer reaches 0.
   */
  respawnTimer: number;
}
```

**Pickup spawn positions (on 1280x720 arena):**

| ID | Position (x, y) | Weapon | Platform |
|---|---|---|---|
| 0 | (200, 400) | Shotgun | Left mid platform |
| 1 | (1080, 400) | SMG | Right mid platform |
| 2 | (640, 250) | Sniper | Top center platform |
| 3 | (350, 550) | Rocket | Lower left platform |
| 4 | (930, 550) | Pistol* | Lower right platform |

*Pickup 4 spawns a random weapon type each time (seeded PRNG), not always Pistol.

**Collection:** Player AABB overlaps pickup AABB (16x16) while `active == true`. Player's weapon immediately switches; previous weapon is lost (no weapon swapping).

---

### ArenaState (packages/sim/src/state.ts)

Tracks the closing walls of the arena.

```typescript
interface ArenaState {
  /** Current left wall X position. Starts at 0, moves right during shrink. */
  leftWall: number;

  /** Current right wall X position. Starts at 1280, moves left during shrink. */
  rightWall: number;

  /** Floor Y position. Fixed at 720. */
  floor: number;

  /** Ceiling Y position. Fixed at 0. */
  ceiling: number;

  /** Whether the arena is currently shrinking. */
  shrinking: boolean;

  /** Platform definitions. Fixed for the entire match. */
  platforms: Platform[];
}

interface Platform {
  /** Left edge X position. */
  x: number;
  /** Top edge Y position. */
  y: number;
  /** Width in pixels. */
  width: number;
  /** Height in pixels (typically 16). */
  height: number;
  /** If true, players can jump through from below. */
  oneWay: boolean;
}
```

---

### MatchQueue (services/server/ -- server only)

Server-side matchmaking state. Not shared with clients.

```typescript
interface QueueEntry {
  /** Colyseus session ID. */
  sessionId: string;

  /** Player's blockchain address. */
  address: string;

  /** Player's current ELO rating (fetched from chain or cached). */
  elo: number;

  /** Unix timestamp (ms) when the player entered the queue. */
  joinedAt: number;

  /** Whether this player is seeking ranked match. */
  ranked: boolean;
}

interface MatchmakingQueue {
  /** Players waiting for a match. */
  entries: QueueEntry[];

  /** Attempt to find a valid pair. Returns null or [QueueEntry, QueueEntry]. */
  findMatch(): [QueueEntry, QueueEntry] | null;

  /** Add a player to the queue. */
  enqueue(entry: QueueEntry): void;

  /** Remove a player (disconnected or matched). */
  dequeue(sessionId: string): void;
}
```

**MVP matchmaking algorithm (FIFO):**
```
findMatch():
  if entries.length >= 2:
    return [entries.shift(), entries.shift()]
  return null
```

**Post-MVP matchmaking algorithm (ELO range):**
```
findMatch():
  for each entry A in entries (oldest first):
    waitTime = now - A.joinedAt
    eloRange = 100 + (waitTime / 10000) * 50   // expands 50 ELO per 10s
    for each entry B in entries (B != A):
      if abs(A.elo - B.elo) <= eloRange:
        return [A, B]
  return null
```

---

### ReplayData (services/server/ -- server only, persisted to R2/IPFS)

Full input log for a match, enabling deterministic replay.

```typescript
interface ReplayData {
  /** Match ID (same as on-chain MatchResult.match_id). */
  matchId: string;

  /** Match configuration used. */
  config: MatchConfig;

  /** Player session ID to blockchain address mapping. */
  players: Map<string, string>;

  /** Per-tick input frames. */
  frames: ReplayFrame[];
}

interface ReplayFrame {
  /** Tick number. */
  tick: number;

  /** Input bitmask per player session ID. */
  inputs: Map<string, number>;
}
```

**Replay hash computation:**
```typescript
function computeReplayHash(replay: ReplayData): Uint8Array {
  const serialized = JSON.stringify({
    matchId: replay.matchId,
    config: replay.config,
    players: Object.fromEntries(replay.players),
    frames: replay.frames.map(f => ({
      tick: f.tick,
      inputs: Object.fromEntries(f.inputs),
    })),
  });
  return sha256(new TextEncoder().encode(serialized));
}
```

The resulting 32-byte hash is stored on-chain in `MatchResult.replay_hash`. Anyone with the full `ReplayData` (from IPFS/R2) can verify it matches the on-chain hash, then replay it through `packages/sim` to independently verify the match outcome.

---

## Entity Relationships

### ER Diagram (ASCII)

```
ON-CHAIN (Minitia Rollup)
==========================

+-------------------+           +-------------------+
|    GameConfig     |           |   MatchResult     |
|-------------------|           |-------------------|
| admin             |           | match_id (PK)     |
| server_public_key +---------->| player1      (FK) +-------+
| match_count       |  verifies | player2      (FK) +----+  |
| season            |  signature| winner        (FK)|    |  |
+-------------------+           | score             |    |  |
                                | round_results[]   |    |  |
                                | server_signature   |    |  |
                                | replay_hash        |    |  |
                                | timestamp          |    |  |
                                | ranked             |    |  |
                                +-------------------+    |  |
                                                         |  |
                                +-------------------+    |  |
                         +------+ PlayerProfile     +<---+--+
                         |      |-------------------|
                         |      | player (PK)       |
                         |      | username (UNIQUE)  |
                         |      | total_matches      |
                         |      | wins, losses       |
                         |      | elo_rating          |
                    owns |      | equipped_skin  (FK)+----------+
                         |      | equipped_weapons[] |          |
                         |      | achievement_badges[]          |
                         |      | created_at         |          |
                         |      +-------------------+          |
                         |                                      |
              +----------v--------+          +------------------v--+
              |    WeaponNFT      |          |   CosmeticNFT       |
              |-------------------|          |---------------------|
              | (Object ID) (PK)  |          | (Object ID) (PK)    |
              | weapon_type       |          | cosmetic_type        |
              | skin_id           |          | item_id              |
              | rarity            |          | name                 |
              | name              |          | description          |
              | description       |          | rarity               |
              | matches_used      |          | times_equipped       |
              | kills_with        |          | minted_at            |
              | minted_at         |          +---------------------+
              +-------------------+

Relationships:
  PlayerProfile.player --< MatchResult.player1 / player2   (1-to-many)
  PlayerProfile.player --< WeaponNFT (ownership)           (1-to-many)
  PlayerProfile.player --< CosmeticNFT (ownership)         (1-to-many)
  PlayerProfile.equipped_skin --> CosmeticNFT               (optional 1-to-1)
  PlayerProfile.equipped_weapons[i] --> WeaponNFT           (optional 1-to-1 per slot)
  PlayerProfile.achievement_badges[i] --> CosmeticNFT       (1-to-many)
  GameConfig.server_public_key --> MatchResult.server_signature (verification)


OFF-CHAIN (Server Memory)
==========================

+-------------------+
|    GameState      |       (exists only during active match)
|-------------------|
| tick              |
| phase             |
| round             |
| scores            |
| rngState          |
| config            |
|                   |
| players -------+--+--> PlayerState (x2)
| projectiles ---+--+--> Projectile[]
| pickups -------+--+--> WeaponPickup[] (x5)
| arena ---------+--+--> ArenaState
+-------------------+         |
                              +--> Platform[] (fixed)

+-------------------+
|  MatchmakingQueue |       (exists in LobbyRoom, persistent)
|-------------------|
| entries[] --------+--> QueueEntry (sessionId, address, elo, joinedAt)
+-------------------+

+-------------------+
|   ReplayData      |       (built during match, persisted to R2/IPFS after)
|-------------------|
| matchId           |
| config            |
| players           |
| frames[] ---------+--> ReplayFrame (tick, inputs per player)
+-------------------+


BOUNDARY: On-Chain <--> Off-Chain
==================================

  GameState (off-chain)  ----match ends---->  MatchResult (on-chain)
  ReplayData (off-chain) ----hash only----->  MatchResult.replay_hash (on-chain)
  PlayerProfile (on-chain) --read at start->  MatchRoom (loads equipped skins)
  WeaponNFT (on-chain)    --read at start->  PlayerState.weapon appearance
  CosmeticNFT (on-chain)  --read at start->  PlayerState.character appearance
```

---

## Enumerations and Constants

### WeaponType

```typescript
// TypeScript (packages/sim, apps/client, services/server)
enum WeaponType {
  Pistol  = 0,
  Shotgun = 1,
  Sniper  = 2,
  Rocket  = 3,
  SMG     = 4,
}
```

```move
// Move (contracts/arena) -- no native enums, use u8 constants
const WEAPON_PISTOL:  u8 = 0;
const WEAPON_SHOTGUN: u8 = 1;
const WEAPON_SNIPER:  u8 = 2;
const WEAPON_ROCKET:  u8 = 3;
const WEAPON_SMG:     u8 = 4;
```

### CosmeticType

```typescript
enum CosmeticType {
  CharacterSkin = 0,
  Emote         = 1,
  ArenaTheme    = 2,
  Title         = 3,
  Badge         = 4,
}
```

### Rarity

```typescript
enum Rarity {
  Common    = 0,
  Uncommon  = 1,
  Rare      = 2,
  Epic      = 3,
  Legendary = 4,
}
```

### Match Phase

```typescript
type MatchPhase = 'countdown' | 'playing' | 'round_end' | 'match_end';
```

Phase transition table:

| Current Phase | Transition Condition | Next Phase |
|---|---|---|
| `countdown` | tick reaches 0 | `playing` |
| `playing` | player dies OR tick reaches maxRoundTicks | `round_end` |
| `round_end` | 3-second timer expires | `countdown` (next round) OR `match_end` |
| `match_end` | terminal state | Room disposal after 30s |

### Input Bitmask Constants

```typescript
const INPUT_LEFT      = 0x01;  // bit 0
const INPUT_RIGHT     = 0x02;  // bit 1
const INPUT_JUMP      = 0x04;  // bit 2
const INPUT_SHOOT     = 0x08;  // bit 3
const INPUT_AIM_UP    = 0x10;  // bit 4
const INPUT_AIM_DOWN  = 0x20;  // bit 5
// bits 6-7 reserved for future use
```

### Physics Constants

```typescript
const GRAVITY          = 0.5;    // pixels/tick^2
const MOVE_SPEED       = 4.0;    // pixels/tick
const JUMP_VELOCITY    = -10.0;  // pixels/tick (upward)
const MAX_FALL_SPEED   = 12.0;   // pixels/tick (terminal velocity)
const MAX_JUMPS        = 2;      // double jump
const PLAYER_WIDTH     = 24;     // pixels
const PLAYER_HEIGHT    = 32;     // pixels
const PLAYER_MAX_HP    = 100;
const SPAWN_INVINCIBILITY = 10;  // ticks
const TICK_RATE        = 60;     // ticks per second
const BROADCAST_RATE   = 20;     // state snapshots per second to clients
```

### Arena Constants

```typescript
const ARENA_WIDTH          = 1280;  // pixels
const ARENA_HEIGHT         = 720;   // pixels
const SHRINK_START_TICK    = 1200;  // 20 seconds
const MAX_ROUND_TICKS      = 1800;  // 30 seconds
const WALL_SPEED           = 0.5;   // pixels/tick during normal shrink
const WALL_SPEED_SUDDEN    = 2.0;   // pixels/tick during sudden death
const WALL_DAMAGE_PER_TICK = 5;     // damage when touching closing wall
const PICKUP_RESPAWN_TICKS = 300;   // 5 seconds
const PICKUP_SIZE          = 16;    // pixels (AABB for collection)
```

### Weapon Stats Table (TypeScript)

```typescript
const WEAPON_STATS: Record<WeaponType, WeaponStats> = {
  [WeaponType.Pistol]:  { damage: 20, ammo: -1, rof: 15, speed: 12, spread: 0,  ttl: 60,  projectiles: 1, splashRadius: 0  },
  [WeaponType.Shotgun]: { damage: 8,  ammo: 6,  rof: 30, speed: 10, spread: 15, ttl: 30,  projectiles: 5, splashRadius: 0  },
  [WeaponType.Sniper]:  { damage: 80, ammo: 3,  rof: 45, speed: 25, spread: 0,  ttl: 120, projectiles: 1, splashRadius: 0  },
  [WeaponType.Rocket]:  { damage: 60, ammo: 2,  rof: 40, speed: 6,  spread: 0,  ttl: 90,  projectiles: 1, splashRadius: 48 },
  [WeaponType.SMG]:     { damage: 12, ammo: 30, rof: 5,  speed: 14, spread: 5,  ttl: 45,  projectiles: 1, splashRadius: 0  },
};

interface WeaponStats {
  damage: number;         // per projectile
  ammo: number;           // -1 = infinite
  rof: number;            // rate of fire in ticks between shots
  speed: number;          // projectile speed in pixels/tick
  spread: number;         // random spread angle in degrees (0 = perfectly accurate)
  ttl: number;            // projectile time-to-live in ticks
  projectiles: number;    // projectiles per shot
  splashRadius: number;   // 0 = no splash, >0 = explosion radius in pixels
}
```

---

## Conventions

### Address Formats

| Context | Format | Example |
|---|---|---|
| On-chain (Move module code) | Hex `0x` prefix, 32 bytes | `0x1a2b3c...` (64 hex chars) |
| On-chain (user-facing, Initia explorer) | Bech32 `init1` prefix | `init1qypqxpq9qcrsszg2pvxq6rs0zqg3yyc5...` |
| Server code (TypeScript) | Hex string without `0x` or with `0x` | `"0x1a2b3c..."` |
| Colyseus session IDs | Random string | `"abc123XYZ"` (Colyseus-generated) |

**Conversion:** Use Initia SDK's `bech32.fromHex()` and `bech32.toHex()` for conversion between formats. Always store as hex internally; convert to bech32 only for display.

### Timestamps

- **On-chain (`u64`):** Unix seconds (not milliseconds). Example: `1712000000` for 2024-04-01T12:00:00Z.
- **Server-side (TypeScript):** `Date.now()` returns milliseconds. Divide by 1000 and floor before sending to chain.
- **Simulation ticks:** Not timestamps. Convert with `seconds = tick / TICK_RATE`.

### ID Formats

| Entity | ID Type | Format | Generated By |
|---|---|---|---|
| Match | UUID v4 string | `"a1b2c3d4-e5f6-4789-abcd-ef0123456789"` | Server at match creation |
| WeaponNFT | Move Object ID | `0x...` (32 bytes) | Minitia at mint time |
| CosmeticNFT | Move Object ID | `0x...` (32 bytes) | Minitia at mint time |
| PlayerProfile | Player address | `0x...` (32 bytes) | Player's wallet |
| Projectile | Incrementing number | `0, 1, 2, ...` | Simulation per match |
| WeaponPickup | Fixed index | `0, 1, 2, 3, 4` | Map definition |
| Colyseus Session | Random string | `"abc123XYZ"` | Colyseus on connect |
| Colyseus Room | Random string | `"roomABC123"` | Colyseus on room create |

### Null/None Handling

- **Move:** `Option<T>` from `std::option`. `option::none()` and `option::some(value)`.
- **TypeScript:** Use `null` (not `undefined`) for nullable fields in shared types. Use `WeaponType | null` pattern.
- **Colyseus Schema:** Use `@filter()` and nullable schema fields per Colyseus v0.15+ patterns.

### Serialization

- **Client <-> Server (WebSocket):** Colyseus Schema binary encoding (automatic). Custom messages use MessagePack.
- **Server <-> Chain (RPC):** JSON-RPC via Initia SDK. Move types are serialized per BCS (Binary Canonical Serialization).
- **Replay data:** JSON (human-readable for debugging). Stored gzipped in Cloudflare R2.
- **Input bitmask:** Single `u8` byte, sent raw in Colyseus message.

---

## Serialization Formats

### Colyseus State Schema

The server's authoritative state is defined as a Colyseus Schema for efficient binary serialization over WebSocket.

```typescript
import { Schema, type, MapSchema, ArraySchema } from "@colyseus/schema";

class ProjectileSchema extends Schema {
  @type("uint32")  id: number;
  @type("float32") x: number;
  @type("float32") y: number;
  @type("float32") vx: number;
  @type("float32") vy: number;
  @type("string")  owner: string;
  @type("uint8")   weaponType: number;
  @type("uint8")   damage: number;
  @type("uint16")  ttl: number;
}

class PlayerSchema extends Schema {
  @type("string")  id: string;
  @type("float32") x: number;
  @type("float32") y: number;
  @type("float32") vx: number;
  @type("float32") vy: number;
  @type("uint8")   hp: number;
  @type("uint8")   weapon: number;
  @type("int16")   ammo: number;
  @type("string")  facing: string;
  @type("boolean") grounded: boolean;
  @type("uint8")   jumpsRemaining: number;
  @type("uint8")   cooldown: number;
  @type("uint8")   invincibility: number;
  @type("boolean") alive: boolean;
}

class PickupSchema extends Schema {
  @type("uint8")   id: number;
  @type("float32") x: number;
  @type("float32") y: number;
  @type("uint8")   weaponType: number;
  @type("boolean") active: boolean;
  @type("uint16")  respawnTimer: number;
}

class ArenaSchema extends Schema {
  @type("float32") leftWall: number;
  @type("float32") rightWall: number;
  @type("boolean") shrinking: boolean;
}

class MatchState extends Schema {
  @type("uint32")                         tick: number;
  @type({ map: PlayerSchema })            players = new MapSchema<PlayerSchema>();
  @type([ ProjectileSchema ])             projectiles = new ArraySchema<ProjectileSchema>();
  @type([ PickupSchema ])                 pickups = new ArraySchema<PickupSchema>();
  @type(ArenaSchema)                      arena = new ArenaSchema();
  @type("uint8")                          round: number;
  @type("string")                         phase: string;
}
```

**Bandwidth estimation:**
- MatchState snapshot: ~200-400 bytes (2 players, 0-10 projectiles, 5 pickups, arena)
- Broadcast rate: 20Hz
- Per-client bandwidth: ~4-8 KB/s downstream
- Input upload: 60 bytes/s per client (1 byte bitmask x 60Hz)
- Total per match: ~10-18 KB/s bidirectional per client

### BCS Serialization (Move)

Move uses BCS (Binary Canonical Serialization) for all on-chain data. The Initia TypeScript SDK handles BCS encoding/decoding automatically when calling Move entry functions.

```typescript
// Example: submitting a match result from server to chain
import { MsgExecute } from "@initia/initia.js";

const msg = new MsgExecute(
  serverAddress,                           // sender
  moduleAddress,                           // contract address
  "match_registry",                        // module name
  "record_match",                          // function name
  [],                                      // type arguments
  [
    bcs.string(matchId),                   // match_id
    bcs.address(player1),                  // player1
    bcs.address(player2),                  // player2
    bcs.address(winner),                   // winner
    bcs.vectorU8(score),                   // score
    bcs.serialize(roundResults),           // round_results (nested)
    bcs.vectorU8(serverSignature),         // server_signature
    bcs.vectorU8(replayHash),              // replay_hash
    bcs.bool(ranked),                      // ranked
  ],
);
```
