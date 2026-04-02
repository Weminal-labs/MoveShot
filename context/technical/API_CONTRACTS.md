# API Contracts

> Defines all communication interfaces in MoveShot: WebSocket protocol (game server ↔ client),
> Move contract functions (on-chain API), and REST queries (chain state reads).

---

## 1. WebSocket Protocol (Colyseus — Client ↔ Server)

### Conventions
- Transport: WebSocket via Colyseus client library
- Server URL: `ws://localhost:2567` (dev), production via Cloudflare Durable Objects
- Rooms: MatchRoom (game), LobbyRoom (pre-match)
- Messages: JSON objects with `type` field for routing
- State sync: Colyseus schema-based (auto-serialized)

### Client → Server Messages

#### Matchmaking
```typescript
// Join quickplay queue
{ type: "quickplay" }

// Create private room
{ type: "create_room" }
// Response: { type: "room_created", roomCode: string }

// Join private room by code
{ type: "join_room", roomCode: string }

// Cancel matchmaking
{ type: "cancel_matchmaking" }
```

#### Gameplay (during match)
```typescript
// Player input — sent on CHANGE ONLY, not every tick
{
  type: "input",
  buttons: number,     // Bitmask: 1=left, 2=right, 4=jump, 8=shoot, 16=aim_active
  aimX: number,        // Mouse/aim X position (world coords)
  aimY: number,        // Mouse/aim Y position (world coords)
  tick: number         // Client's current tick (for prediction reconciliation)
}
```

#### Player Setup
```typescript
{ type: "set_username", username: string }
{ type: "set_wallet", walletAddress: string }
{ type: "set_equipped_skin", skinId: string }
{ type: "set_equipped_weapons", weaponSkins: Record<WeaponType, string> }
{ type: "ready" }    // In lobby, player signals ready
```

### Server → Client Messages

#### Matchmaking
```typescript
{ type: "matched", opponent: { username: string, walletAddress: string, skinId: string } }
{ type: "match_not_found" }   // Timeout after 30s
{ type: "room_created", roomCode: string }
{ type: "error", message: string }
```

#### Match Lifecycle
```typescript
// Countdown before round starts
{ type: "countdown", seconds: number }  // 3, 2, 1

// Round start
{ type: "round_start", roundNumber: number }

// State broadcast — every tick (60Hz)
{
  type: "state",
  tick: number,
  players: {
    [id: string]: {
      x: number, y: number,
      vx: number, vy: number,
      hp: number,
      weapon: WeaponType,
      facing: "left" | "right",
      alive: boolean,
      grounded: boolean,
      animation: string   // "idle" | "run" | "jump" | "wall_slide" | "shoot" | "death"
    }
  },
  projectiles: Array<{
    id: string, x: number, y: number,
    vx: number, vy: number,
    weapon: WeaponType, owner: string
  }>,
  pickups: Array<{
    id: string, x: number, y: number,
    weapon: WeaponType, active: boolean
  }>,
  arena: {
    leftWall: number,    // Current left boundary (moves inward during shrink)
    rightWall: number    // Current right boundary
  }
}

// Kill event
{ type: "kill", killer: string, victim: string, weapon: WeaponType }

// Round end
{
  type: "round_end",
  roundNumber: number,
  winner: string,        // Player ID
  score: [number, number], // [player1_rounds_won, player2_rounds_won]
  duration: number       // Ticks elapsed
}

// Match end
{
  type: "match_end",
  winner: string,
  finalScore: [number, number],
  matchId: string,       // UUID for on-chain recording
  txHash?: string        // Transaction hash once recorded on-chain
}

// Match recorded on-chain confirmation
{ type: "match_recorded", txHash: string, matchId: string }
```

---

## 2. Move Contract API (On-Chain Functions)

### Module: `game_config`
**Address:** `{MODULE_ADDRESS}::game_config`

```move
// Initialize game config (called once on deploy)
public entry fun initialize(admin: &signer, server_pubkey: vector<u8>)

// Update server public key (admin only)
public entry fun update_server_key(admin: &signer, new_pubkey: vector<u8>)

// View functions
#[view]
public fun get_config(): (address, vector<u8>, u64, u64)
// Returns: (admin, server_pubkey, match_count, season)
```

### Module: `match_registry`
**Address:** `{MODULE_ADDRESS}::match_registry`

```move
// Record a match result (called by server via auto-signed tx)
public entry fun record_match(
    submitter: &signer,
    match_id: String,
    player1: address,
    player2: address,
    winner: address,
    score_p1: u8,          // Rounds won by player 1
    score_p2: u8,          // Rounds won by player 2
    round_details: vector<u8>,  // BCS-encoded RoundResult[]
    server_signature: vector<u8>,  // ed25519 signature over match data
    replay_hash: vector<u8>,       // SHA-256 of replay data
    ranked: bool
)

// View functions
#[view]
public fun get_match(match_id: String): MatchResult

#[view]
public fun get_player_matches(player: address, limit: u64, offset: u64): vector<MatchResult>

#[view]
public fun get_match_count(): u64

#[view]
public fun get_recent_matches(limit: u64): vector<MatchResult>
```

### Module: `player_profile`
**Address:** `{MODULE_ADDRESS}::player_profile`

```move
// Create profile (called on first wallet connect)
public entry fun create_profile(player: &signer, username: String)

// Update username
public entry fun update_username(player: &signer, new_username: String)

// Called by match_registry after recording (friend function)
public(friend) fun update_stats(player: address, won: bool, elo_change: i64)

// View functions
#[view]
public fun get_profile(player: address): PlayerProfile

#[view]
public fun get_leaderboard(limit: u64): vector<PlayerProfile>

#[view]
public fun profile_exists(player: address): bool
```

### Module: `weapon_nft`
**Address:** `{MODULE_ADDRESS}::weapon_nft`

```move
// Mint a weapon NFT (admin/system)
public entry fun mint_weapon(
    minter: &signer,
    recipient: address,
    weapon_type: u8,       // 0=Pistol, 1=Shotgun, 2=Sniper, 3=Rocket, 4=SMG
    skin_id: String,
    rarity: u8,            // 0=Common, 1=Uncommon, 2=Rare, 3=Epic, 4=Legendary
    name: String,
    description: String
)

// Batch mint default weapons for new player
public entry fun mint_starter_pack(minter: &signer, recipient: address)

// Transfer weapon to another player
public entry fun transfer_weapon(owner: &signer, weapon_id: ObjectID, recipient: address)

// Equip weapon skin (player marks which skin to use in-game)
public entry fun equip_weapon(player: &signer, weapon_id: ObjectID, slot: u8)

// Unequip weapon skin
public entry fun unequip_weapon(player: &signer, slot: u8)

// Update weapon stats after match (friend, called by match_registry)
public(friend) fun increment_stats(weapon_id: ObjectID, kills: u64, matches: u64)

// View functions
#[view]
public fun get_weapon(weapon_id: ObjectID): WeaponNFT

#[view]
public fun get_inventory(player: address): vector<WeaponNFT>

#[view]
public fun get_equipped(player: address): vector<Option<ObjectID>>  // 5 slots
```

### Module: `cosmetic_nft`
**Address:** `{MODULE_ADDRESS}::cosmetic_nft`

```move
// Mint cosmetic NFT
public entry fun mint_cosmetic(
    minter: &signer,
    recipient: address,
    cosmetic_type: u8,     // 0=CharacterSkin, 1=Emote, 2=ArenaTheme, 3=Title, 4=Badge
    item_id: String,
    name: String,
    description: String,
    rarity: u8
)

// Batch mint default cosmetics for new player
public entry fun mint_default_cosmetics(minter: &signer, recipient: address)

// Equip cosmetic
public entry fun equip_cosmetic(player: &signer, cosmetic_id: ObjectID, slot: u8)

// Unequip cosmetic
public entry fun unequip_cosmetic(player: &signer, slot: u8)

// Transfer cosmetic
public entry fun transfer_cosmetic(owner: &signer, cosmetic_id: ObjectID, recipient: address)

// View functions
#[view]
public fun get_cosmetic(cosmetic_id: ObjectID): CosmeticNFT

#[view]
public fun get_cosmetics(player: address): vector<CosmeticNFT>

#[view]
public fun get_equipped_cosmetics(player: address): EquippedCosmetics
```

---

## 3. REST API (Chain State Queries)

### Conventions
- Base URL: `http://localhost:1317` (dev), testnet REST endpoint (prod)
- Format: JSON responses
- No authentication needed for read queries
- Use @initia/initia.js RESTClient for typed queries

### Query Player Profile
```
GET /initia/move/v1/accounts/{address}/resources/{MODULE_HEX}::player_profile::PlayerProfile
```

### Query Match Result
```
GET /initia/move/v1/view_function
Body: {
  "address": "{MODULE_ADDRESS}",
  "module_name": "match_registry",
  "function_name": "get_match",
  "type_arguments": [],
  "arguments": ["{match_id}"]
}
```

### Query Weapon Inventory
```
GET /initia/move/v1/view_function
Body: {
  "address": "{MODULE_ADDRESS}",
  "module_name": "weapon_nft",
  "function_name": "get_inventory",
  "type_arguments": [],
  "arguments": ["{player_address}"]
}
```

### Query Leaderboard
```
GET /initia/move/v1/view_function
Body: {
  "address": "{MODULE_ADDRESS}",
  "module_name": "player_profile",
  "function_name": "get_leaderboard",
  "type_arguments": [],
  "arguments": ["20"]
}
```

### Indexer API
```
Base: http://localhost:8080 (dev)
GET /tx/{txHash}           — Transaction details
GET /account/{address}     — Account info
GET /block/{height}        — Block details
```

---

## 4. Frontend Transaction Patterns

### Sending a Move Transaction (with auto-sign)
```typescript
import { MsgExecute } from '@initia/initia.proto/initia/move/v1/tx';
import { useInterwovenKit } from '@initia/interwovenkit-react';

const { requestTxSync, initiaAddress, autoSign } = useInterwovenKit();
const isAutoSignEnabled = autoSign.isEnabledByChain[CHAIN_ID];

// Example: Record match result
await requestTxSync({
  chainId: CHAIN_ID,
  autoSign: isAutoSignEnabled,
  feeDenom: isAutoSignEnabled ? GAS_DENOM : undefined,
  messages: [{
    typeUrl: '/initia.move.v1.MsgExecute',
    value: MsgExecute.fromPartial({
      sender: initiaAddress,
      moduleAddress: MODULE_ADDRESS,
      moduleName: 'match_registry',
      functionName: 'record_match',
      typeArgs: [],
      args: [
        bcs.serialize('string', matchId),
        bcs.serialize('address', player1),
        bcs.serialize('address', player2),
        bcs.serialize('address', winner),
        bcs.serialize('u8', scoreP1),
        bcs.serialize('u8', scoreP2),
        bcs.serialize('vector<u8>', roundDetails),
        bcs.serialize('vector<u8>', serverSignature),
        bcs.serialize('vector<u8>', replayHash),
        bcs.serialize('bool', ranked),
      ],
    }),
  }],
});
```

### Reading Chain State
```typescript
import { RESTClient } from '@initia/initia.js';

const client = new RESTClient(REST_URL);

// Get player profile
const profile = await client.move.viewFunction(
  MODULE_ADDRESS,
  'player_profile',
  'get_profile',
  [],
  [playerAddress]
);

// Get weapon inventory
const weapons = await client.move.viewFunction(
  MODULE_ADDRESS,
  'weapon_nft',
  'get_inventory',
  [],
  [playerAddress]
);
```
