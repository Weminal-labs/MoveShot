# MoveShot Architecture

> Comprehensive technical architecture for MoveShot, a competitive 2D platformer shooter on the Initia blockchain.
>
> Last updated: 2026-04-02

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Component Architecture](#component-architecture)
3. [Key Design Decisions](#key-design-decisions)
4. [Data Flow Diagrams](#data-flow-diagrams)
5. [Infrastructure](#infrastructure)
6. [Security Model](#security-model)

---

## System Overview

### High-Level Architecture

```
+------------------------------------------------------------------+
|                        PLAYER'S BROWSER                          |
|                                                                  |
|  +---------------------------+  +-----------------------------+  |
|  |     React Shell           |  |    InterwovenKit Provider   |  |
|  |  (Menus, HUD, Overlays)   |  |   (Wallet + Auto-Signing)  |  |
|  +------------+--------------+  +-------------+---------------+  |
|               |   Event Bus                   |                  |
|  +------------v-------------------------------v---------------+  |
|  |                    Phaser 3 Canvas                          |  |
|  |  MenuScene | LobbyScene | GameScene | ResultsScene          |  |
|  +-----+----------------------------------------------+-------+  |
|        |  Client Prediction (packages/sim)             |         |
|        |                                               |         |
+--------|-----------------------------------------------|--------+
         | WebSocket (Colyseus)                          | HTTPS (JSON-RPC)
         | (inputs up, state down)                       | (txs, queries)
         |                                               |
+--------|------------------+               +------------|--------+
|  CLOUDFLARE WORKERS /     |               |   MINITIA ROLLUP    |
|  DURABLE OBJECTS          |               |   (Initia L2)       |
|                           |               |                     |
|  +---------------------+ |               |  +----------------+ |
|  |   Colyseus Server   | |   HTTPS/RPC   |  | match_registry | |
|  |                     +----------------->|  | weapon_nft     | |
|  |  LobbyRoom          | |               |  | cosmetic_nft   | |
|  |  MatchRoom           | |               |  | player_profile | |
|  |                     | |               |  +----------------+ |
|  +----------+----------+ |               |                     |
|             |             |               +---------------------+
|  +----------v----------+ |
|  | Canonical Simulation| |
|  | (packages/sim)      | |
|  | 60Hz Deterministic  | |
|  +---------------------+ |
|                           |
+---------------------------+
```

### Component Summary

| Component | Tech | Deployed To | Purpose |
|---|---|---|---|
| Game Client | Phaser 3 + React + Vite | Cloudflare Pages | Rendering, input, wallet UI |
| Shared Sim | TypeScript library | Bundled in client + server | Deterministic physics & combat |
| Game Server | Colyseus.js | Cloudflare Workers / Durable Objects | Authoritative game state, matchmaking |
| Smart Contracts | Move (MoveVM) | Minitia rollup (Initia L2) | NFTs, match records, profiles |
| Wallet Layer | InterwovenKit | Client-side | Wallet connection, auto-signing |

### Monorepo Structure

```
initiate-arena/
  apps/
    client/              # Phaser 3 + React + Vite frontend
      src/
        components/      # React UI components (menus, HUD, overlays)
        scenes/          # Phaser scenes (Menu, Lobby, Game, Results)
        network/         # Colyseus client wrapper
        blockchain/      # InterwovenKit hooks and helpers
        assets/          # Sprites, audio, tilemaps
  packages/
    sim/                 # Shared deterministic simulation
      src/
        physics.ts       # Gravity, AABB collision, platform detection
        combat.ts        # Weapon damage, projectile trajectories, hit detection
        arena.ts         # Map boundaries, platform layout, wall closure
        state.ts         # GameState type definitions
        input.ts         # Input bitmask encoding/decoding
        loop.ts          # Fixed-timestep 60Hz game loop
  services/
    server/              # Colyseus game server
      src/
        rooms/           # LobbyRoom, MatchRoom definitions
        matchmaking/     # Queue logic, ELO matching
        attestation/     # ed25519 signing of match results
        blockchain/      # Server-side chain submission
  contracts/
    arena/               # Move smart contracts
      sources/
        match_registry.move
        weapon_nft.move
        cosmetic_nft.move
        player_profile.move
        game_config.move
  context/               # Project documentation
  pnpm-workspace.yaml
```

---

## Component Architecture

### 1. Game Client (apps/client/)

#### React + Phaser Integration

The client uses a **React shell wrapping a Phaser 3 canvas**. React owns all non-game UI (menus, wallet connection, HUD overlays, post-match screens), while Phaser owns the game rendering loop.

```
React App Root
  |
  +-- InterwovenKitProvider        (wallet context)
  |     |
  |     +-- WalletButton           (connect/disconnect)
  |     +-- AutoSignToggle         (enable ghost wallet)
  |
  +-- AppRouter
        |
        +-- MainMenu               (React component)
        +-- LobbyView              (React + Phaser LobbyScene)
        +-- GameView               (React HUD + Phaser GameScene)
        |     |
        |     +-- PhaserContainer   (div ref -> Phaser.Game mounts here)
        |     +-- HUDOverlay        (React: HP bars, ammo, timer, round score)
        |     +-- KillFeed          (React: recent kill notifications)
        |
        +-- ResultsView            (React: match summary, NFT rewards)
```

#### Event Bus Pattern (React <-> Phaser Communication)

React and Phaser communicate through a shared `EventEmitter` singleton, avoiding tight coupling between the two rendering systems.

```typescript
// Shared event bus - instantiated once, imported by both React and Phaser
// packages/sim/src/events.ts (or apps/client/src/events.ts)

type GameEvents = {
  'player:damaged':    { playerId: string; hp: number; source: string };
  'player:killed':     { playerId: string; killerId: string; weapon: string };
  'round:start':       { round: number };
  'round:end':         { round: number; winnerId: string };
  'match:end':         { winnerId: string; score: [number, number] };
  'weapon:pickup':     { playerId: string; weapon: WeaponType };
  'arena:shrink':      { tick: number };
  'hud:update':        { hp: number; ammo: number; weapon: WeaponType };
  'wallet:connected':  { address: string };
  'wallet:sign':       { txHash: string };
};
```

**Data flow direction:**
- Phaser -> React: Game events (damage, kills, round changes) update React HUD state
- React -> Phaser: Wallet status, lobby selections, settings changes

#### Scene Structure

| Scene | Responsibility | Transitions To |
|---|---|---|
| `BootScene` | Asset preloading, spritesheet parsing | `MenuScene` |
| `MenuScene` | Main menu, mode selection | `LobbyScene` |
| `LobbyScene` | Matchmaking queue, opponent found animation | `GameScene` |
| `GameScene` | Core gameplay loop, input handling, rendering | `ResultsScene` |
| `ResultsScene` | Match summary, replay option, NFT claim | `MenuScene` or `LobbyScene` |

#### Network Layer (Colyseus Client)

```typescript
// apps/client/src/network/colyseus-client.ts

class GameNetworkClient {
  private client: Colyseus.Client;
  private room: Colyseus.Room<MatchState> | null;

  // Connection lifecycle
  connect(serverUrl: string): void;
  joinLobby(): Promise<Colyseus.Room>;
  joinMatch(matchId?: string): Promise<Colyseus.Room<MatchState>>;
  leave(): void;

  // Input sending (client -> server)
  sendInput(bitmask: number): void;        // 60Hz, every tick
  sendReady(): void;                        // Pre-round ready signal
  sendRematch(): void;                      // Post-match rematch request

  // State listening (server -> client)
  onStateChange(callback: (state: MatchState) => void): void;
  onMessage(type: string, callback: (data: any) => void): void;
}
```

The client sends **only input bitmasks** to the server. It never sends position, velocity, or HP. The server runs the canonical simulation and broadcasts authoritative state back.

**Client-side prediction:** The client also runs `packages/sim` locally to provide immediate visual feedback. On each server state update, the client reconciles its predicted state with the authoritative state, snapping entities if the delta exceeds a threshold.

#### Blockchain Layer (InterwovenKit)

```typescript
// apps/client/src/blockchain/hooks.ts

// InterwovenKit hooks used throughout the client
useWallet()          // Connection state, address, chain info
useAutoSign()        // Enable/disable ghost wallet for seamless txs
useSignAndSubmit()   // Submit Move transactions

// Key interactions:
// 1. Equip weapon NFT before match
// 2. Equip cosmetic before match
// 3. Claim match result NFT after match (server submits, client verifies)
// 4. View player profile stats
```

**Auto-signing flow:** InterwovenKit's ghost wallet allows pre-approved transaction patterns to execute without per-transaction wallet popups. This is critical for game UX -- players should never see a wallet confirmation during gameplay.

---

### 2. Shared Simulation (packages/sim/)

The simulation package is the **single source of truth** for game physics, combat, and state transitions. It runs identically on both client (for prediction) and server (for authority).

#### Deterministic 60Hz Game Loop

```typescript
// packages/sim/src/loop.ts

const TICK_RATE = 60;                    // 60 updates per second
const TICK_DURATION_MS = 1000 / 60;      // ~16.67ms per tick

function simulateTick(state: GameState, inputs: Map<string, number>): GameState {
  // 1. Apply inputs (decode bitmasks -> player intent)
  applyInputs(state, inputs);

  // 2. Physics step
  applyGravity(state);
  moveEntities(state);
  resolveCollisions(state);

  // 3. Combat step
  updateProjectiles(state);
  checkProjectileHits(state);
  checkPlayerDamage(state);

  // 4. Pickup step
  checkWeaponPickups(state);
  updatePickupRespawns(state);

  // 5. Arena step
  if (state.tick >= ARENA_SHRINK_START_TICK) {
    shrinkArena(state);
    checkArenaDamage(state);
  }

  // 6. Game phase transitions
  checkRoundEnd(state);
  checkMatchEnd(state);

  state.tick++;
  return state;
}
```

**Why determinism matters:**
1. **Replay verification:** Any match can be replayed by feeding the same inputs through the simulation. The `replay_hash` stored on-chain is a SHA-256 of the full input log, enabling anyone to independently verify match outcomes.
2. **Consistency:** Client prediction and server authority produce identical results for the same inputs, minimizing visual snapping.
3. **Future ZK proofs:** A deterministic simulation can be compiled to a ZK circuit (e.g., via RISC Zero or SP1), enabling trustless match verification without server attestation. Not needed for hackathon but architecturally prepared for.

#### Physics System

```
Constants:
  GRAVITY           = 0.5       (pixels/tick^2, downward)
  MOVE_SPEED        = 4.0       (pixels/tick, horizontal)
  JUMP_VELOCITY     = -10.0     (pixels/tick, upward impulse)
  MAX_FALL_SPEED    = 12.0      (terminal velocity)
  MAX_JUMPS         = 2         (double jump)
  PLAYER_WIDTH      = 24        (pixels, AABB)
  PLAYER_HEIGHT     = 32        (pixels, AABB)

Collision detection:
  - AABB (Axis-Aligned Bounding Box) for all entities
  - Platform detection: one-way platforms (pass through from below)
  - Wall collision: solid boundaries, arena walls
  - Entity-entity: no player-player collision (pass through each other)
```

#### Combat System

```
Weapon Stats:
  +----------+--------+------+-------+--------+----------+---------+
  | Weapon   | Damage | Ammo | RoF   | Speed  | Spread   | TTL     |
  |          |        |      |(ticks)|(px/tick)| (deg)    | (ticks) |
  +----------+--------+------+-------+--------+----------+---------+
  | Pistol   | 20     | inf  | 15    | 12     | 0        | 60      |
  | Shotgun  | 8x5    | 6    | 30    | 10     | 15       | 30      |
  | Sniper   | 80     | 3    | 45    | 25     | 0        | 120     |
  | Rocket   | 60     | 2    | 40    | 6      | 0        | 90      |
  | SMG      | 12     | 30   | 5     | 14     | 5        | 45      |
  +----------+--------+------+-------+--------+----------+---------+

  - All players start with Pistol (infinite ammo)
  - Picked-up weapons replace current weapon
  - When ammo depletes, auto-switch back to Pistol
  - Rocket has splash damage radius of 48 pixels
  - HP: 100 per player, no regeneration
  - Invincibility frames: 10 ticks after spawn
```

#### Input Bitmask Encoding

```
Bit layout (8-bit):
  Bit 0: LEFT      (0x01)
  Bit 1: RIGHT     (0x02)
  Bit 2: JUMP      (0x04)
  Bit 3: SHOOT     (0x08)
  Bit 4: AIM_UP    (0x10)
  Bit 5: AIM_DOWN  (0x20)
  Bit 6: (reserved)
  Bit 7: (reserved)

Example: Moving right + jumping + shooting = 0b00001110 = 0x0E = 14

Why bitmask:
  - Minimal network payload (1 byte per tick per player)
  - Easy to serialize/deserialize
  - Deterministic: no floating-point aim angles at this stage
  - At 60Hz, two players = 120 bytes/second of input traffic
```

#### Arena and Wall Closure

```
Arena layout (1280 x 720 base resolution):

  +--[WALL]------------------------------------------[WALL]--+
  |                                                            |
  |        ___________              ___________                |
  |       |___PLAT____|            |___PLAT____|               |
  |                                                            |
  |                    ________________                        |
  |  ___________      |____PLAT________|      ___________     |
  | |___PLAT____|                             |___PLAT____|    |
  |                                                            |
  |              ___________      ___________                  |
  |             |___PLAT____|    |___PLAT____|                 |
  |                                                            |
  +--[FLOOR]------------------------------------------[FLOOR]--+

  Wall closure mechanic:
    - Starts at tick 1200 (20 seconds into round)
    - Left and right walls move inward at 0.5 px/tick
    - Players touching closing walls take 5 damage/tick
    - Forces engagement, prevents camping
    - Round hard-ends at tick 1800 (30 seconds) -- player with more HP wins
    - If HP tied at 1800: sudden death (walls accelerate to 2 px/tick)
```

---

### 3. Game Server (services/server/)

#### Colyseus Room Types

**LobbyRoom:**
- Persistent room, always running
- Players join on app start, leave when entering a match
- Handles: matchmaking queue, player presence, chat (stretch goal)
- Broadcasts: queue position, estimated wait time, opponent found notification

**MatchRoom:**
- Created per match, destroyed after result submission
- Max 2 players (1v1)
- Lifecycle: created -> waiting -> countdown -> playing -> round_end -> (repeat) -> match_end -> disposed
- Runs canonical `packages/sim` simulation at 60Hz server tick
- Accepts only input bitmasks from clients
- Broadcasts authoritative GameState to both clients at 20Hz (every 3rd tick) for bandwidth efficiency
- Full 60Hz state used internally for simulation accuracy

#### Server Authority Model

```
Client A                    Server                     Client B
   |                          |                            |
   |-- input bitmask (60Hz) ->|                            |
   |                          |<-- input bitmask (60Hz) ---|
   |                          |                            |
   |                          | [run simulateTick()]       |
   |                          | [canonical state updated]  |
   |                          |                            |
   |<--- state snapshot (20Hz)|--- state snapshot (20Hz) ->|
   |                          |                            |
   | [reconcile prediction]   |   [reconcile prediction]   |
```

**What the server validates:**
- Inputs are well-formed (valid bitmask, within range)
- Inputs arrive within timing window (reject stale inputs > 500ms old)
- Client is in correct match and match phase
- No duplicate or replayed inputs (monotonic tick counter)

**What the server does NOT trust from clients:**
- Position, velocity, HP, ammo (all computed server-side)
- Kill claims, damage claims
- Match result claims

#### Match Lifecycle

```
1. Player A requests match (joins LobbyRoom queue)
2. Player B requests match (joins LobbyRoom queue)
3. Server pairs A + B (FIFO for MVP, ELO-range for post-MVP)
4. Server creates MatchRoom, notifies both players
5. Both players join MatchRoom
6. Countdown phase (3 seconds, tick -180 to 0)
7. Round starts (tick 0)
   a. Players spawn at predefined positions
   b. 5 weapon pickups spawn at predefined positions
   c. Simulation runs at 60Hz
   d. Arena walls start closing at tick 1200
   e. Round ends when: player dies, or tick 1800 (HP comparison)
8. Round end phase (3 seconds, show round result)
9. Repeat steps 6-8 for up to 3 rounds (best-of-3, first to 2 wins)
10. Match end phase
    a. Server computes final MatchResult
    b. Server signs result with ed25519 key
    c. Server submits MatchResult to Minitia (match_registry module)
    d. Server broadcasts result + tx hash to both clients
11. MatchRoom disposed after 30-second grace period (for reconnection)
```

#### Server Attestation (ed25519)

```
The server holds an ed25519 private key (stored as Cloudflare Worker secret).
The corresponding public key is registered on-chain in GameConfig.

Signing payload:
  SHA-256(
    match_id ||
    player1_address ||
    player2_address ||
    winner_address ||
    score_bytes ||
    round_results_serialized ||
    replay_hash
  )

The match_registry Move module verifies this signature before recording
any match result. This prevents fabricated match results from being
submitted by unauthorized parties.

Trust model for hackathon:
  - Single trusted server signs results
  - On-chain verification of signature
  - Good enough for hackathon; upgrade path to multi-server
    attestation or ZK proofs post-hackathon
```

#### Matchmaking

**MVP (Hackathon):**
- Simple FIFO queue
- First two players in queue get matched
- No rating consideration
- Instant match if 2+ players waiting

**Post-MVP:**
- ELO-based matchmaking
- Rating range window that expands over time (start +/-100, expand 50 per 10s)
- Separate ranked and unranked queues
- Party queue (2-player teams for future 2v2 mode)

---

### 4. Smart Contracts (contracts/arena/)

#### Module Architecture

```
+------------------+
|   game_config    |  (singleton: admin, server pubkey, season)
+--------+---------+
         |
         | reads server_public_key for signature verification
         |
+--------v---------+       +-----------------+       +-----------------+
|  match_registry  |       |   weapon_nft    |       |  cosmetic_nft   |
|                  |       |                 |       |                 |
| record_match()   |       | mint()          |       | mint()          |
| get_match()      |       | transfer()      |       | transfer()      |
| get_player_      |       | update_stats()  |       | equip()         |
|   matches()      |       | get_weapon()    |       | get_cosmetic()  |
+--------+---------+       +--------+--------+       +--------+--------+
         |                          |                          |
         | updates stats            | reads equipped           | reads equipped
         |                          |                          |
+--------v--------------------------v--------------------------v--------+
|                         player_profile                                |
|                                                                       |
| create_profile()    update_stats()    equip_weapon()                  |
| get_profile()       get_leaderboard() equip_cosmetic()                |
+-----------------------------------------------------------------------+
```

#### Module Details

**game_config.move**
- Singleton resource on the module deployer's account
- Stores admin address, server ed25519 public key, global match counter, current season
- Only admin can update server public key (key rotation)
- Season increments reset leaderboards but preserve NFT stats

**match_registry.move**
- Core module: records verified match results on-chain
- `record_match()` verifies server ed25519 signature before storing
- Emits events for indexing: `MatchRecorded`, `SeasonReset`
- Updates both players' `PlayerProfile` stats (wins, losses, ELO)
- Stores full `MatchResult` struct as a resource

**weapon_nft.move**
- Move Object-based NFT (using Initia's object model)
- Minted by server after match based on drops/rewards
- Tracks lifetime stats: `matches_used`, `kills_with`
- Stats updated by `match_registry` after each match
- Rarity determined by server (weighted random, higher rarity = lower probability)

**cosmetic_nft.move**
- Similar structure to weapon_nft but for visual-only items
- Character skins, emotes, arena themes, titles, badges
- No gameplay impact (pure cosmetic)
- Can be earned through achievements or seasonal rewards

**player_profile.move**
- Created on first match or explicit registration
- Stores cumulative stats, ELO rating, equipped loadout
- Equipment slots reference Object IDs of owned NFTs
- Leaderboard queries via view functions

#### On-Chain vs Off-Chain Split

| Data | Location | Rationale |
|---|---|---|
| Match results (outcomes, scores) | On-chain | Verifiable, permanent record |
| Replay hash | On-chain | Enables off-chain replay verification |
| Full replay data (input logs) | Off-chain (IPFS/R2) | Too large for chain storage |
| Player profiles (stats, ELO) | On-chain | Trustless leaderboards |
| NFT ownership + metadata | On-chain | True ownership, tradeable |
| NFT images/sprites | Off-chain (IPFS/R2) | Large binary data |
| Live game state (positions, HP) | Server memory only | Ephemeral, 60Hz updates |
| Matchmaking queue | Server memory only | Ephemeral, low-latency needed |
| Chat messages | Server memory only | Ephemeral (MVP) |

---

### 5. Infrastructure

#### Cloudflare Pages (Frontend)

```
Build pipeline:
  pnpm install -> pnpm build (Vite) -> output: apps/client/dist/

Cloudflare Pages config:
  - Build command: cd apps/client && pnpm build
  - Output directory: apps/client/dist
  - Environment variables:
      VITE_COLYSEUS_URL    = wss://game.moveshot.workers.dev
      VITE_MINITIA_RPC     = https://rpc.minitia.moveshot.initia.xyz
      VITE_CHAIN_ID        = moveshot-minitia-1
  - Preview deployments on PRs
  - Production on main branch merge
```

#### Cloudflare Workers + Durable Objects (Game Server)

```
Architecture:
  Worker (entry point)
    |
    +-- /lobby endpoint -> routes to LobbyDurableObject
    |                      (single global instance, sticky WebSocket)
    |
    +-- /match/:id endpoint -> routes to MatchDurableObject
                               (per-match instance, 2 WebSocket connections)

Why Durable Objects:
  - WebSocket hibernation: connections survive Worker restarts
  - Per-match isolation: each match is its own Durable Object
  - Single-threaded execution: no race conditions in game simulation
  - Geographic placement: Durable Object placed near first player to connect
  - Built-in persistence: alarm API for match cleanup timeouts

Worker secrets:
  - ATTESTATION_PRIVATE_KEY  (ed25519 private key for signing match results)
  - MINITIA_PRIVATE_KEY      (server wallet for submitting txs to chain)
```

#### Minitia Rollup (Initia L2)

```
Local development:
  - Weave CLI: `weave init` to scaffold, `weave start` for local node
  - Local node runs MoveVM with instant finality
  - Deploy contracts: `weave move publish --path contracts/arena`

Testnet deployment:
  - Initia testnet faucet for gas tokens
  - Deploy via Weave CLI pointing to testnet RPC
  - Separate GameConfig with testnet server public key

Transaction flow:
  - Server submits match results (server pays gas, players never pay for match recording)
  - Players submit equip/unequip txs (auto-signed via ghost wallet, minimal gas)
  - NFT minting by server (server pays gas)
```

#### Auto-Signing and Zero Friction

InterwovenKit's auto-signing eliminates wallet popup friction:

```
Initial setup (one-time):
  1. Player connects wallet (Keplr, Leap, or Initia Wallet)
  2. Player enables auto-sign
  3. Main wallet signs a "session key" approval tx
  4. Ghost wallet (derived session key) is authorized for:
     - equip/unequip operations on player_profile
     - No token transfers (security boundary)
     - Time-limited (24h session, renewable)

During gameplay:
  - All equip/cosmetic txs use ghost wallet -> no popups
  - Match result recording is server-initiated -> player not involved
  - Only high-value operations (NFT transfer, sell) require main wallet approval
```

---

## Key Design Decisions

### Why Colyseus over Raw WebSocket

| Factor | Colyseus | Raw WebSocket |
|---|---|---|
| Room management | Built-in, with lifecycle hooks | Manual implementation |
| Matchmaking | Built-in primitives | Build from scratch |
| State synchronization | Schema-based binary encoding | Custom serialization |
| Reconnection handling | Built-in with seat reservation | Manual implementation |
| Client libraries | Official JS/TS client | Write your own |
| Cloudflare compatibility | Adapter available for Workers | N/A (raw is native) |
| Development speed | Faster (hackathon priority) | Slower |

**Decision:** Colyseus. The built-in room lifecycle, matchmaking queue, and state sync schema save substantial development time. The Chickenz reference uses raw WebSocket, but their matchmaking and state sync code is ~1500 lines that Colyseus provides out of the box.

**Trade-off:** Colyseus adds ~80KB to server bundle and constrains state sync patterns to its schema model. Acceptable for hackathon scope.

### Why Deterministic Sim in Shared Package

The same simulation code (`packages/sim`) runs on both client and server. This is the **most critical architectural decision** in the project.

**Benefits:**
1. Client-side prediction is free -- same code, same results
2. Replay verification is trivial -- feed inputs, compare hash
3. No physics divergence between client and server
4. Single codebase to maintain for game logic
5. Future ZK proving requires deterministic execution

**Constraints this imposes:**
- No `Math.random()` -- use seeded PRNG (seed from match_id)
- No floating-point accumulation -- use fixed-point or integer math for physics
- No `Date.now()` -- use tick counter only
- No async/await in simulation step -- pure synchronous function
- Platform-independent: identical output on Node.js and browser

**Reference:** Chickenz uses this exact pattern with their `shared/` package for deterministic simulation across client and server.

### Why Server Attestation over ZK Proofs

| Factor | Server Attestation (chosen) | ZK Proofs (future) |
|---|---|---|
| Implementation time | 1-2 days | 2-4 weeks |
| Trust model | Trust server operator | Trustless |
| Verification cost | ed25519 verify (cheap) | ZK verify (expensive on-chain) |
| Proving time | Instant (just sign) | Minutes per match |
| Infrastructure | None extra | Prover infrastructure |
| Hackathon feasibility | Yes | No |

**Decision:** Server attestation for hackathon. The upgrade path to ZK is preserved because the simulation is already deterministic and the replay hash is stored on-chain. Post-hackathon, a ZK circuit can be built that proves "this input sequence produces this match result" without trusting the server.

### Why Move over Solidity

| Factor | Move (MoveVM / Initia) | Solidity (EVM) |
|---|---|---|
| Resource safety | Native -- resources cannot be copied/dropped accidentally | Manual -- developer must enforce |
| NFT model | First-class objects with ownership | ERC-721 contract pattern |
| Reentrancy | Impossible by design (no dynamic dispatch) | Major attack vector |
| Game asset modeling | Natural fit (resources = game items) | Requires careful pattern |
| Initia ecosystem | Native, first-class support | Requires EVM compatibility layer |
| Developer tooling | Weave CLI, Initia SDK | Mature (Hardhat, Foundry) |

**Decision:** Move. The resource-oriented model is a natural fit for game assets (weapons, cosmetics are resources that have exactly one owner). The Initia ecosystem provides Move-native tools. The trade-off is a smaller developer ecosystem and fewer reference implementations compared to Solidity.

### On-Chain vs Off-Chain Split Rationale

**Principle:** Put on-chain only what requires trustless verification or true ownership. Everything else stays off-chain for performance and cost.

- **Match results on-chain:** Players need trustless proof they won/lost. Disputes are resolved by on-chain record. Leaderboards are trustless.
- **NFTs on-chain:** True ownership enables trading, composability with other Initia apps. Stats on NFTs (kills, matches) are verifiable.
- **Game state off-chain:** 60Hz state updates cannot go on-chain (latency, cost). Game state is ephemeral -- only the outcome matters.
- **Replay data off-chain:** Full input logs are too large for chain storage but the hash is on-chain, enabling anyone to verify a replay against the recorded hash.

---

## Data Flow Diagrams

### Match Lifecycle

```
Player A                    Server                     Player B          Minitia
   |                          |                            |                |
   |--- joinLobby() -------->|                            |                |
   |                          |<------ joinLobby() --------|                |
   |                          |                            |                |
   |                          | [matchmaking: pair A + B]  |                |
   |                          |                            |                |
   |<-- matchFound(roomId) ---|--- matchFound(roomId) ---->|                |
   |                          |                            |                |
   |--- joinMatch(roomId) -->|<--- joinMatch(roomId) -----|                |
   |                          |                            |                |
   |<-- phase: countdown -----|---- phase: countdown ----->|                |
   |          (3s)            |           (3s)             |                |
   |                          |                            |                |
   |=== ROUND 1 BEGINS ======|============================|                |
   |                          |                            |                |
   |--- input (60Hz) ------->|<------ input (60Hz) --------|                |
   |                          | [simulateTick() x60/sec]   |                |
   |<-- stateSnapshot (20Hz)-|-- stateSnapshot (20Hz) --->|                |
   |                          |                            |                |
   |         ... gameplay continues until kill or timeout ...|               |
   |                          |                            |                |
   |<-- phase: round_end ----|---- phase: round_end ----->|                |
   |                          |                            |                |
   |=== ROUND 2 (and maybe 3) same pattern ===============|                |
   |                          |                            |                |
   |<-- phase: match_end ----|---- phase: match_end ----->|                |
   |       (winner, score)    |       (winner, score)      |                |
   |                          |                            |                |
   |                          |--- record_match(result, sig) ------------->|
   |                          |                            |                |
   |                          |<------------- tx_hash, confirmation -------|
   |                          |                            |                |
   |<-- matchRecorded(txHash)|-- matchRecorded(txHash) -->|                |
   |                          |                            |                |
   |--- leaveMatch() ------->|<------ leaveMatch() --------|                |
   |                          | [dispose room after 30s]   |                |
```

### Weapon NFT Minting and Equipping

```
Server                          Minitia                      Player
  |                                |                            |
  | [match ends, reward determined]|                            |
  |                                |                            |
  |--- weapon_nft::mint(           |                            |
  |      player_addr,              |                            |
  |      weapon_type,              |                            |
  |      rarity,                   |                            |
  |      metadata                  |                            |
  |    ) ------------------------>|                            |
  |                                | [creates WeaponNFT object] |
  |                                | [ownership -> player_addr] |
  |<--- tx_hash, object_id -------|                            |
  |                                |                            |
  |--- notify: nft_minted --------|-------------------------->|
  |    (object_id, metadata)       |                            |
  |                                |                            |
  |                                |    [player wants to equip] |
  |                                |                            |
  |                                |<-- player_profile::       |
  |                                |    equip_weapon(           |
  |                                |      object_id,            |
  |                                |      slot_index            |
  |                                |    ) --(auto-signed)-------|
  |                                |                            |
  |                                | [updates PlayerProfile]    |
  |                                | [verifies ownership]       |
  |                                |                            |
  |                                |--- tx confirmed ---------->|
```

### Auto-Signing Flow

```
Player                        Wallet Extension         Minitia           Ghost Wallet
  |                                |                      |                   |
  | [first time: enable auto-sign] |                      |                   |
  |                                |                      |                   |
  |--- "Enable Auto-Sign" ------->|                      |                   |
  |                                |                      |                   |
  |    [wallet popup: approve      |                      |                   |
  |     session key grant]         |                      |                   |
  |                                |                      |                   |
  |--- approve ------------------->|                      |                   |
  |                                |--- grant_session_key |                   |
  |                                |    (ghost_pubkey,    |                   |
  |                                |     permissions,     |                   |
  |                                |     expiry) -------->|                   |
  |                                |                      |                   |
  |                                |<-- tx confirmed -----|                   |
  |<-- auto-sign enabled ----------|                      |                   |
  |                                |                      |                   |
  | [subsequent equip operations]  |                      |                   |
  |                                |                      |                   |
  |--- equip_weapon(obj_id) -------|------- (bypassed) ---|------------------>|
  |                                |                      |                   |
  |                                |                      |<-- signed tx -----|
  |                                |                      |                   |
  |                                |                      | [execute tx]      |
  |<-- tx confirmed (no popup!) ---|------- ------------- |                   |
  |                                |                      |                   |
  | [high-value: NFT transfer]     |                      |                   |
  |                                |                      |                   |
  |--- transfer_nft() ------------>| [wallet popup:       |                   |
  |                                |  approve transfer]   |                   |
  |--- approve ------------------->|                      |                   |
  |                                |--- signed tx ------->|                   |
  |<-- tx confirmed ---------------|------- --------------|                   |
```

---

## Security Model

### Threat Model

| Threat | Mitigation |
|---|---|
| Client sends fake position/HP | Server ignores -- runs its own simulation |
| Client sends input at wrong time | Server validates tick number and match phase |
| Fabricated match result submitted to chain | On-chain ed25519 signature verification |
| Server key compromise | Key rotation via `game_config::update_server_key()` (admin only) |
| Replay attack (re-submit old match) | `match_id` uniqueness check on-chain |
| Speed hacking (send inputs faster than 60Hz) | Server enforces tick-rate ceiling, drops excess inputs |
| Man-in-the-middle on WebSocket | WSS (TLS) enforced on Cloudflare Workers |
| NFT duplication | Move resource model prevents copy/drop by design |
| Unauthorized NFT minting | Only server address (registered in GameConfig) can call mint |

### Trust Boundaries

```
+---------------------------+
|  UNTRUSTED: Client        |
|  - Inputs only            |
|  - Display rendering      |
|  - No authority over state|
+---------------------------+
         |
         | WebSocket (WSS)
         |
+---------------------------+
|  TRUSTED: Game Server     |
|  - Canonical simulation   |
|  - Match result signing   |
|  - NFT minting authority  |
+---------------------------+
         |
         | JSON-RPC (HTTPS)
         |
+---------------------------+
|  TRUSTLESS: Minitia Chain |
|  - Signature verification |
|  - Asset ownership        |
|  - Immutable match records|
+---------------------------+
```

---

## Appendix: Reference Architecture Comparison (Chickenz)

| Aspect | MoveShot | Chickenz |
|---|---|---|
| Game engine | Phaser 3 | Phaser 3 |
| Framework | React + Vite | Vanilla JS |
| Multiplayer | Colyseus (rooms, matchmaking) | Custom WebSocket |
| Shared sim | `packages/sim` (pnpm workspace) | `shared/` directory |
| Blockchain | Initia (MoveVM) | Stellar (Soroban) |
| Auth | InterwovenKit (auto-sign) | Freighter wallet |
| Deploy | Cloudflare Pages + Workers | Custom server |
| Determinism | Yes (same as Chickenz) | Yes |
| Server authority | Yes (same as Chickenz) | Yes |

MoveShot follows the same core architectural patterns as Chickenz (deterministic shared simulation, server authority, client prediction) but upgrades the infrastructure layer (Colyseus for networking, Cloudflare for deployment, MoveVM for asset safety).
