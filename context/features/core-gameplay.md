# Feature: Core Gameplay — Movement, Combat, and Match Flow

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

The deterministic physics simulation that powers all gameplay in MoveShot. This package (`packages/sim/`) is the single source of truth for movement, combat, projectiles, weapon behaviour, hit detection, arena mechanics, and match flow. It runs identically on both client (for prediction) and server (for authority), producing the same output given the same inputs. Every gameplay mechanic lives here: character physics (run, jump, double jump, wall slide, wall jump), five distinct weapons with unique fire patterns, projectile-to-player AABB hit detection, the stomp/aerial-slash grapple mechanic, arena shrink at 20 seconds, and the full best-of-3 round lifecycle. This is the heart of MoveShot.

---

## Users

- **Players** — directly experience every system in this feature during matches. Movement responsiveness, weapon feel, and hit detection accuracy determine whether the game feels fun or frustrating.
- **Server** — runs the canonical simulation at 60Hz to produce authoritative game state. The server never renders anything; it only steps the sim and broadcasts results.
- **Client** — runs a local copy of the sim for client-side prediction, applying local inputs immediately so the player feels zero-latency controls, then reconciling with authoritative server state when it arrives.
- **Bot AI** — feeds synthetic inputs into the sim for testing and practice matches when no human opponent is available.

---

## User Stories

- As a **player**, I want to run, jump, double jump, wall slide, and wall jump with tight responsive controls so that movement feels fast and precise like a competitive platformer.
- As a **player**, I want to pick up weapons that spawn on the map and shoot other players so that combat is varied and skill-based.
- As a **player**, I want each weapon to feel distinct (shotgun spread vs. sniper precision vs. rocket splash) so that weapon choice is a meaningful tactical decision.
- As a **player**, I want to see my HP and know when I'm taking damage so that I can react and play defensively when low.
- As a **player**, I want the arena to shrink at 20 seconds so that matches end decisively and camping is punished.
- As a **player**, I want best-of-3 matches with clear round transitions so that I feel the competitive tension build across rounds.
- As a **player**, I want to perform an aerial sword slash (stomp) on an enemy's head as an alternative kill method so that there's a melee option beyond guns.
- As a **developer**, I want the simulation to be fully deterministic (same inputs always produce same outputs) so that client prediction and server authority produce identical results.
- As a **developer**, I want the sim to be an isolated package with no rendering code so that it can be imported by both client and server without modification.

---

## Behaviour

### Happy Path

#### Movement
1. Player presses LEFT or RIGHT arrow key. Character accelerates at **0.8 units/tick** in that direction, capped at **4.0 units/tick** max run speed.
2. Player releases the key. Character decelerates at **0.6 units/tick** until velocity reaches zero. No ice-skating — the character stops promptly.
3. Player presses JUMP while grounded (edge-triggered: fires only on the tick the button transitions from unpressed to pressed, using `prevInput` comparison). Character receives an initial vertical velocity of **-10.5 units/tick** (negative = upward). Gravity pulls at **0.6 units/tick** every tick.
4. While airborne, player presses JUMP again. Double jump fires with the same **-10.5** initial velocity but only once per airborne state. Resets when the character lands on a platform.
5. Player moves toward a wall while airborne. Character enters **wall slide** state: gravity is reduced to **0.2 units/tick** (1/3 normal), character slides down slowly. A wall-slide sprite plays.
6. Player presses JUMP while wall sliding. **Wall jump** fires: character receives **-10.5** vertical velocity and **6.0** horizontal velocity away from the wall. Double jump is still available after a wall jump.

#### Physics
1. Every tick, gravity (**0.6 units/tick**) is added to vertical velocity.
2. Velocity is added to position.
3. AABB collision detection runs against all platforms in the map. If the character's bounding box (24x32px) overlaps a platform:
   - **Floor collision** (landing): character Y is snapped to the platform top. Vertical velocity set to 0. `grounded = true`. Double jump resets.
   - **Ceiling collision** (bonking head): character Y is snapped to platform bottom. Vertical velocity set to 0.
   - **Wall collision** (side): character X is snapped to the wall edge. If airborne and holding toward the wall, enter wall slide.
4. Penetration resolution uses minimum translation vector to push the character out of the platform along the shortest axis.
5. The step function runs a **single step per tick** (no sub-steps). At 60Hz, hitbox sizes are large enough relative to projectile speeds that tunnelling is not a practical problem.

#### Weapons
1. Five weapon pickups spawn at predetermined map positions at round start. Each is a floating, rotating sprite with a glow effect.
2. Player walks over a weapon pickup. The weapon is added to inventory, replacing any previously held weapon (only one weapon at a time besides the default pistol).
3. Player aims with the mouse (aim direction = angle from character centre to mouse position in world coordinates). Player clicks to fire.
4. Weapon fires if cooldown has elapsed. A projectile entity is created at the character's muzzle position with the weapon's specific properties. Each weapon has a **projectile lifetime** (ticks) — projectiles are destroyed when lifetime reaches 0.

| Weapon  | Damage | Cooldown (ticks) | Projectile Speed | Lifetime (ticks) | Special Behaviour                                                  |
|---------|--------|-------------------|------------------|-------------------|--------------------------------------------------------------------|
| Pistol  | 15     | 10                | 12.0             | 90                | Default weapon. Infinite ammo. Always available.                   |
| Shotgun | 60     | 20                | 10.0             | 45                | Fires **6 pellets** in a 30-degree spread cone. Each pellet deals 10 damage. Total damage if all pellets hit = 60. |
| Sniper  | 80     | 60                | 20.0             | 120               | Single high-damage projectile. Fastest travel speed. Narrow hitbox (2px wide). |
| Rocket  | 50     | 25                | 8.0              | 120               | On impact: deals 50 direct damage + creates a **40px radius splash zone** dealing **25 splash damage** to any player within range (including the shooter). |
| SMG     | 10     | 5                 | 11.0             | 60                | Rapid fire. Lowest per-shot damage but highest DPS at close range. Slight random spread (+-3 degrees). |

5. Projectiles travel in a straight line at their speed each tick. They are destroyed when they hit a platform, leave the arena bounds, hit a player, or their **lifetime reaches 0**.
6. **Weapon pickup respawning:** When a pickup is collected, it starts a respawn timer of **300 ticks (5 seconds)**. On respawn, the pickup appears at the same position with the **next weapon in a rotation cycle** (cycles through all 5 weapon types in order).

#### Hit Detection
1. Every tick, each projectile's AABB is tested against each player's AABB (24x32px).
2. On overlap: the projectile is destroyed, the target player takes damage equal to the weapon's damage value.
3. Rocket splash: when a rocket projectile is destroyed (by hitting a platform or player), a splash check runs. All players within 40px radius of the impact point take 25 splash damage. The direct-hit player takes 50 (direct) + 25 (splash) = 75 total.
4. Players cannot damage themselves with their own projectiles (except rocket splash self-damage, which deals 15 reduced self-splash).

#### HP System
1. All players start each round with **100 HP**.
2. Damage is subtracted from HP. There is no armour, shields, or damage reduction (MVP).
3. When HP reaches 0, the player dies. Death triggers: death animation, round-end check.
4. There is no respawning within a round. 1 life per round.

#### Stomp / Aerial Sword Slash (Grapple Mechanic)
1. Player is falling (positive Y velocity) and their feet hitbox (bottom 4px of AABB) overlaps the top of an enemy's head hitbox (top 8px of AABB).
2. Stomp initiates: attacker locks onto the victim. A sword-slash animation plays.
3. While stomping: victim takes **1 damage every 2 ticks** (0.5 DPS). Maximum **50 damage per stomp session** (cap). Attacker is locked in position on victim's head. **Attacker can still aim and shoot** during the stomp (movement is suppressed but weapon input is preserved).
4. Victim auto-runs in random directions with random timer reversals (seeded PRNG). Victim can **escape** by alternating LEFT and RIGHT inputs (edge-detected). Each correct press adds **17 to the escape meter** (threshold: 100). Meter decays by **1 per tick** if not mashing.
5. When escape meter reaches 100%, victim breaks free and both players are pushed apart (attacker launched upward at -8.0, victim knocked sideways at 6.0).
6. After escape, victim gains **90 ticks (1.5 seconds) of stomp immunity** (cooldown). Cannot be stomped again during this period.
7. During stomp, both players are invulnerable to projectiles from other sources (irrelevant in 1v1 but future-proofs for FFA).

#### Arena Shrink
1. At round start, the arena boundaries match the full map dimensions (e.g., 800x600 play area).
2. At **tick 1200** (20 seconds at 60Hz), arena shrink begins. Two invisible kill walls start closing in from left and right.
3. Walls move inward at **0.5 pixels per tick** (30 pixels per second). Visual warning: red tint on the shrinking edges, pulsing danger indicator.
4. Any player whose AABB overlaps a kill wall takes **5 damage per tick** (300 DPS). This is unsurvivable for more than ~0.3 seconds.
5. The walls stop closing when they reach a **100px gap** at the arena centre (minimum fight space).
6. If the round timer reaches 30 seconds (1800 ticks) with both players alive, the player with **higher remaining HP wins the round**. If HP is tied, the round is a **draw** (neither player scores a point).

#### Round Flow
1. **Spawn phase (tick 0):** Both players spawn at predetermined positions on opposite sides of the arena. Players cannot move for 60 ticks (1 second) while a "ROUND [N]" title displays.
2. **Fight phase (tick 60-1200):** Normal gameplay. Weapon pickups are available. Full movement and combat.
3. **Shrink phase (tick 1200-1800):** Arena walls close in. Weapon pickups that are outside the shrink zone are destroyed. Urgency increases.
4. **Round end:** Triggered by player death OR timer expiry. The sim sets `roundWinner` to the surviving/higher-HP player. A 2-second freeze frame shows the kill or timeout result.

#### Match Flow
1. **Lobby → Match start:** When both players are ready, a 3-second countdown ("3... 2... 1... FIGHT!") plays. No movement allowed during countdown.
2. **Round 1:** Plays as described above.
3. **Intermission (2 seconds):** Score display ("Player1: 1 — Player2: 0"). Players see their next spawn positions.
4. **Round 2:** Plays. If one player has 2 round wins, match ends immediately.
5. **Round 3 (if needed):** Tiebreaker round. Same rules.
6. **Match end:** Winner display with stats (kills, damage dealt, weapons used). Match result is submitted for on-chain recording.

### Edge Cases & Rules

- **Simultaneous death (same tick):** Both players die in the same tick (e.g., rocket splash kills both). The round is a draw. If this is Round 3 and scores are tied 1-1, the match is a draw (extremely rare; flagged for on-chain recording as a draw).
- **Disconnect during match:** If a player disconnects, they forfeit all remaining rounds. Opponent wins the match. Server waits 5 seconds for reconnection before declaring forfeit.
- **No weapon picked up:** Player fights with the default Pistol for the entire round. This is a valid strategy.
- **Weapon pickup contested:** If both players touch a weapon pickup on the same tick, the player with the lower player index gets it (deterministic tie-breaking).
- **Self-rocket:** Rocket splash self-damage deals 15 (reduced from 25). A player can kill themselves with a rocket if at 15 HP or below.
- **Wall jump chain:** A player can repeatedly wall jump off the same wall if they drift back toward it between jumps. This is intentional and allows skilled wall-jump climbing.
- **Zero-velocity platform landing:** If a player's vertical velocity is exactly 0 and they are touching a platform surface, they are considered grounded.
- **Projectile-on-projectile:** Projectiles do NOT collide with each other. They pass through.
- **Out of bounds:** If a player somehow exits the arena bounds (e.g., extreme knockback), they take 10 damage per tick until they return or die.
- **Stomp on a stomping player:** If Player A is stomping Player B, and Player C (future FFA) tries to stomp Player A, it fails — the stomping player has invulnerability.
- **Max fall speed:** Terminal velocity is capped at **12.0 units/tick** to prevent tunnelling.

---

## Connections

- **Depends on:** Nothing. This is the foundational package. All other features depend on it.
- **Triggers:** `multiplayer-networking` (server runs this sim), `game-client-ui` (client renders this sim's state), `wallet-integration` (match results from this sim are recorded on-chain).
- **Shares data with:** `packages/sim/types.ts` defines the canonical `GameState`, `PlayerState`, `ProjectileState`, `InputState`, `WeaponType`, `RoundPhase`, and `MatchPhase` types used by both server and client.

---

## MVP vs Full Version

| Aspect                  | MVP (v1)                                                          | Full Version                                                          |
|-------------------------|-------------------------------------------------------------------|-----------------------------------------------------------------------|
| Movement                | Run, jump, double jump, wall slide, wall jump                     | + Dash ability, ledge grab, crouch                                    |
| Weapons                 | 5 weapons (Pistol, Shotgun, Sniper, Rocket, SMG)                  | + Grenade launcher, beam rifle, melee sword                           |
| Stomp mechanic          | Should-have; implement if time permits                            | Full grapple system with counter-attacks                              |
| Arena shrink            | Horizontal walls only                                             | + Vertical shrink, random shrink patterns                             |
| Maps                    | 1 arena map                                                       | 5+ maps with hazards (lava, spikes, moving platforms)                 |
| Game modes              | 1v1 best-of-3                                                     | + FFA (4 players), 2v2 teams, king-of-the-hill                       |
| Physics                 | Single step per tick (no sub-steps, matches Chickenz)              | Same (proven sufficient at 60Hz)                                      |
| Weapon skins            | Default appearance only                                           | Cosmetic skins per weapon (from on-chain NFTs)                        |
| Damage numbers          | No floating damage numbers                                        | Floating damage numbers on hit                                        |
| Kill cam / replay       | None                                                              | Round-end kill cam, full match replay from sim playback               |

---

## Security Considerations

- **Determinism is security:** The server runs the authoritative sim. The client's local sim is for prediction only. The server NEVER trusts client-reported positions, HP, or damage. All game state derives from server-side `step()` calls.
- **Input validation:** Server validates all client inputs before feeding them to the sim. Inputs are a bitmask of buttons (LEFT, RIGHT, JUMP, SHOOT, INTERACT) plus an aim angle (clamped to valid range). Any invalid input is rejected.
- **Tick rate enforcement:** Server runs at a fixed 60Hz tick rate. If a client sends inputs faster than the tick rate, excess inputs are dropped. If a client sends inputs slower, the last known input persists.
- **No client-side weapon stats:** Weapon damage, cooldowns, and projectile speeds live in `packages/sim/constants.ts` and are enforced server-side. A modified client cannot increase damage or reduce cooldowns.
- **Anti-speedhack:** The server's tick clock is the only source of truth. A client cannot advance the sim faster than the server allows.
- **Position bounding:** Player positions are clamped to arena bounds every tick. Even if a bug produces an out-of-bounds position, the next tick corrects it.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T40    | `[ ]`  | Create `packages/sim/` package with `package.json`, tsconfig, and entry point `index.ts` that exports all public types and the `step()` function |
| T41    | `[ ]`  | Define all game types in `packages/sim/types.ts`: `GameState`, `PlayerState`, `ProjectileState`, `WeaponPickupState`, `InputState`, `WeaponType` enum, `RoundPhase` enum, `MatchPhase` enum, `ArenaState`, `StompState` |
| T42    | `[ ]`  | Define all constants in `packages/sim/constants.ts`: movement speeds, gravity, jump velocities, weapon stats table (with projectile lifetimes), arena dimensions, tick rate, shrink timing, stomp values (corrected from Chickenz), weapon respawn timer, PRNG seed |
| T43    | `[ ]`  | Implement `packages/sim/physics.ts`: `applyGravity()`, `applyVelocity()`, `resolveAABBCollisions()` (floor/ceiling/wall with minimum translation vector), `checkGrounded()`, `checkWallContact()`, terminal velocity clamping |
| T44    | `[ ]`  | Implement character movement in `packages/sim/physics.ts` or `movement.ts`: `processMovement(player, input, prevInput)` handling acceleration, deceleration, edge-triggered jump (with grounded check + prevInput), double jump (with airborne tracking), wall slide (reduced gravity), wall jump (velocity redirect + wall detach) |
| T45    | `[ ]`  | Implement `packages/sim/map.ts`: `MapData` type (array of platform AABBs), at least one arena layout (platforms, spawn points, weapon spawn positions), `createDefaultMap()` factory |
| T46    | `[ ]`  | Implement `packages/sim/weapons.ts`: `fireWeapon(player, weaponType, aimAngle)` returning new projectile(s) with lifetime. Handle per-weapon logic: single shot (pistol/sniper), 6-pellet spread (shotgun, seeded PRNG for jitter), splash flag (rocket), rapid fire (SMG). Cooldown tracking per player. |
| T47    | `[ ]`  | Implement `packages/sim/projectiles.ts`: `updateProjectiles(state)` — move all projectiles, decrement lifetime, destroy when lifetime=0, check AABB overlap with players (skip shooter), apply damage on hit, destroy on platform collision or out-of-bounds. Rocket splash logic: on destroy, check 40px radius for splash damage. |
| T48    | `[ ]`  | Implement weapon pickup system: spawn 5 pickups at map-defined positions at round start, `checkWeaponPickup(player, pickups)` — AABB overlap grants weapon to player, removes pickup from map. Contested pickup: lower index wins. **Respawn system:** collected pickups respawn after 300 ticks with next weapon in WEAPON_ROTATION cycle. |
| T49    | `[ ]`  | Implement HP and damage system: `applyDamage(player, amount)`, death check (`hp <= 0`), death state flag, invulnerability during stomp. Self-damage reduction for rocket splash (15 instead of 25). |
| T50    | `[ ]`  | Implement stomp/aerial slash mechanic: detect feet-on-head overlap, lock attacker to victim, 1 dmg every 2 ticks (50 HP cap), rider can aim+shoot, victim auto-runs (seeded PRNG), escape meter (17/press, 1/tick decay, threshold 100), escape push-apart, 90-tick cooldown immunity. |
| T51    | `[ ]`  | Implement arena shrink in `packages/sim/map.ts` or `arena.ts`: start at tick 1200, walls close at 0.5px/tick, kill wall damage (5/tick), minimum gap (100px), destroy weapon pickups outside bounds. |
| T52    | `[ ]`  | Implement `packages/sim/step.ts`: the master `step(state, inputs, prevInputs)` function. **Single step per tick** (no sub-steps). Process inputs (edge-triggered via prevInputs), apply movement/physics, update projectiles (decrement lifetime), check hits, check stomps, update arena shrink, deathLingerTimer, check round-end conditions. Return new `GameState`. |
| T53    | `[ ]`  | Implement round flow logic: spawn phase (60 tick freeze), fight phase, shrink phase, round-end detection (death or timeout), winner determination (surviving player or higher HP), draw handling. |
| T54    | `[ ]`  | Implement match flow logic: 3-second countdown, round transitions with 2-second intermission, best-of-3 scoring, match-end detection (first to 2 round wins), final result packaging. |
| T55    | `[ ]`  | Write unit tests for the sim: determinism test (same inputs = same outputs over 1000 ticks), movement tests (acceleration, deceleration, jump heights), weapon damage tests, AABB collision tests, arena shrink tests, round/match flow tests. Minimum 20 test cases. |

---

## Implementation Guide

### Package Structure

```
packages/sim/
  package.json          # name: "@arena/sim", main: "dist/index.js", types: "dist/index.d.ts"
  tsconfig.json         # strict: true, target: ES2020, module: ESNext
  src/
    index.ts            # Re-exports: step, createInitialState, types, constants
    types.ts            # All type definitions
    constants.ts        # All magic numbers — NEVER hardcode values in logic files
    step.ts             # Master step() function
    physics.ts          # Gravity, velocity, AABB collision resolution
    movement.ts         # Character movement processing (optional — can live in physics.ts)
    weapons.ts          # Weapon firing, cooldowns, projectile creation
    projectiles.ts      # Projectile movement, hit detection, splash
    map.ts              # Map data, platform layouts, spawn points, weapon spawn positions
    arena.ts            # Arena shrink logic (optional — can live in map.ts)
    stomp.ts            # Stomp/grapple mechanic (optional — can live in step.ts)
    prng.ts             # Mulberry32 seeded PRNG: prngNext(state) → [value, nextState]
    hash.ts             # FNV-1a state hashing for determinism verification (optional)
  tests/
    step.test.ts
    physics.test.ts
    weapons.test.ts
    projectiles.test.ts
```

### Key Type Definitions (types.ts)

```typescript
export enum WeaponType {
  Pistol = 'pistol',
  Shotgun = 'shotgun',
  Sniper = 'sniper',
  Rocket = 'rocket',
  SMG = 'smg',
}

export enum RoundPhase {
  Countdown = 'countdown',   // 3-second pre-round
  Spawn = 'spawn',           // 60-tick freeze at round start
  Fight = 'fight',           // Normal gameplay
  Shrink = 'shrink',         // Arena closing in
  Ended = 'ended',           // Round over, freeze frame
}

export enum MatchPhase {
  Lobby = 'lobby',
  Countdown = 'countdown',
  Playing = 'playing',
  Intermission = 'intermission',
  Ended = 'ended',
}

export interface AABB {
  x: number;      // top-left X
  y: number;      // top-left Y
  w: number;      // width
  h: number;      // height
}

export interface InputState {
  buttons: number;  // bitmask: LEFT=1, RIGHT=2, JUMP=4, SHOOT=8, INTERACT=16
  aimX: number;     // mouse X in world coordinates
  aimY: number;     // mouse Y in world coordinates
}

export interface PlayerState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  grounded: boolean;
  doubleJumpAvailable: boolean;
  wallSliding: boolean;
  wallDirection: -1 | 0 | 1;  // -1 left wall, 0 none, 1 right wall
  weapon: WeaponType;
  weaponCooldown: number;      // ticks remaining until can fire
  alive: boolean;
  facingRight: boolean;
  stompState: StompState | null;
  stompCooldownTicks: number;  // immunity ticks remaining after stomp escape
  roundsWon: number;
}

export interface ProjectileState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ownerId: string;
  weapon: WeaponType;
  damage: number;
  lifetime: number;           // ticks remaining before auto-destroy
  alive: boolean;
}

export interface WeaponPickupState {
  id: string;
  x: number;
  y: number;
  weapon: WeaponType;
  alive: boolean;
  respawnTimer: number;       // ticks until respawn (0 = available)
  rotationIndex: number;      // index in WEAPON_ROTATION for next spawn
}

export interface StompState {
  attackerId: string;
  victimId: string;
  totalDamageDealt: number;   // tracks toward STOMP_MAX_DAMAGE cap
  escapeMeter: number;        // 0-100
  ticksSinceLastDamage: number; // for STOMP_DAMAGE_INTERVAL timing
}

export interface ArenaState {
  leftWall: number;
  rightWall: number;
  shrinking: boolean;
}

export interface GameState {
  tick: number;
  players: Record<string, PlayerState>;
  projectiles: ProjectileState[];
  weaponPickups: WeaponPickupState[];
  arena: ArenaState;
  roundPhase: RoundPhase;
  matchPhase: MatchPhase;
  currentRound: number;       // 1, 2, or 3
  roundWinner: string | null; // player ID or null
  matchWinner: string | null; // player ID or null
  matchOver: boolean;         // set after deathLingerTimer expires
  deathLingerTimer: number;   // 30-tick delay after final kill before matchOver
  scores: Record<string, number>; // player ID → rounds won
  rngState: number;           // Mulberry32 PRNG state for deterministic randomness
}
```

### Constants Pattern (constants.ts)

```typescript
export const TICK_RATE = 60;
export const ROUND_DURATION_TICKS = 1800;     // 30 seconds
export const SHRINK_START_TICK = 1200;         // 20 seconds
export const SPAWN_FREEZE_TICKS = 60;          // 1 second
export const COUNTDOWN_TICKS = 180;            // 3 seconds
export const INTERMISSION_TICKS = 120;         // 2 seconds
export const DEATH_LINGER_TICKS = 30;          // 0.5s post-kill time before matchOver
export const WEAPON_PICKUP_RESPAWN_TICKS = 300; // 5 seconds

// Movement
export const MAX_RUN_SPEED = 4.0;
export const RUN_ACCELERATION = 0.8;
export const RUN_DECELERATION = 0.6;
export const JUMP_VELOCITY = -10.5;
export const GRAVITY = 0.6;
export const WALL_SLIDE_GRAVITY = 0.2;
export const WALL_JUMP_HORIZONTAL = 6.0;
export const TERMINAL_VELOCITY = 12.0;

// Player
export const PLAYER_WIDTH = 24;
export const PLAYER_HEIGHT = 32;
export const PLAYER_MAX_HP = 100;

// Arena
export const SHRINK_SPEED = 0.5;              // px per tick
export const SHRINK_MIN_GAP = 100;            // px
export const KILL_WALL_DAMAGE = 5;            // per tick

// Stomp
export const STOMP_DAMAGE = 1;                // 1 HP damage
export const STOMP_DAMAGE_INTERVAL = 2;       // applied every 2 ticks
export const STOMP_MAX_DAMAGE = 50;           // cap per stomp session
export const STOMP_ESCAPE_THRESHOLD = 100;
export const STOMP_ESCAPE_PER_PRESS = 17;
export const STOMP_ESCAPE_DECAY = 1;          // per tick
export const STOMP_COOLDOWN_TICKS = 90;       // 1.5s immunity after escape

// Weapon stats table
export const WEAPON_STATS: Record<WeaponType, {
  damage: number;
  cooldown: number;
  speed: number;
  lifetime: number;
  pellets: number;
  spreadAngle: number;
  splashRadius: number;
  splashDamage: number;
  selfSplashDamage: number;
}> = {
  [WeaponType.Pistol]:  { damage: 15, cooldown: 10, speed: 12, lifetime: 90,  pellets: 1, spreadAngle: 0,    splashRadius: 0,  splashDamage: 0,  selfSplashDamage: 0  },
  [WeaponType.Shotgun]: { damage: 10, cooldown: 20, speed: 10, lifetime: 45,  pellets: 6, spreadAngle: 30,   splashRadius: 0,  splashDamage: 0,  selfSplashDamage: 0  },
  [WeaponType.Sniper]:  { damage: 80, cooldown: 60, speed: 20, lifetime: 120, pellets: 1, spreadAngle: 0,    splashRadius: 0,  splashDamage: 0,  selfSplashDamage: 0  },
  [WeaponType.Rocket]:  { damage: 50, cooldown: 25, speed: 8,  lifetime: 120, pellets: 1, spreadAngle: 0,    splashRadius: 40, splashDamage: 25, selfSplashDamage: 15 },
  [WeaponType.SMG]:     { damage: 10, cooldown: 5,  speed: 11, lifetime: 60,  pellets: 1, spreadAngle: 3,    splashRadius: 0,  splashDamage: 0,  selfSplashDamage: 0  },
};

// Weapon rotation for pickup respawning
export const WEAPON_ROTATION: WeaponType[] = [
  WeaponType.Pistol, WeaponType.Shotgun, WeaponType.Sniper,
  WeaponType.Rocket, WeaponType.SMG,
];
```

### Step Function Pattern (step.ts)

```typescript
import { GameState, InputState } from './types';
import { applyGravity, applyVelocity, resolveCollisions } from './physics';
import { processMovement } from './movement';
import { updateProjectiles, checkHits } from './projectiles';
import { checkWeaponPickups, fireWeapon } from './weapons';
import { updateArenaShrink } from './arena';
import { updateStomp } from './stomp';
import { checkRoundEnd, advanceMatchPhase } from './match';

/**
 * Advance the game state by one tick. Single step (no sub-steps).
 * MUST be pure: no side effects, no Math.random(), no Date.now().
 * Same inputs + same state = same output. Always.
 *
 * Takes both current inputs AND previous inputs for edge detection.
 * Jump is edge-triggered: fires only when JUMP is pressed this tick
 * but was NOT pressed last tick.
 */
export function step(
  state: GameState,
  inputs: Record<string, InputState>,
  prevInputs: Record<string, InputState>
): GameState {
  // Deep clone state to maintain immutability
  let next = structuredClone(state);
  next.tick += 1;

  // Handle death linger timer (0.5s post-kill delay before matchOver)
  if (next.deathLingerTimer > 0) {
    next.deathLingerTimer -= 1;
    if (next.deathLingerTimer === 0) {
      next.matchOver = true;
    }
    // During linger, winner can still move and projectiles still travel
  }

  // Skip processing during non-play phases
  if (next.roundPhase === 'countdown' || next.roundPhase === 'ended') {
    return advanceMatchPhase(next);
  }

  // Single step per tick — no sub-steps needed at 60Hz
  for (const [playerId, player] of Object.entries(next.players)) {
    if (!player.alive) continue;
    const input = inputs[playerId] ?? { buttons: 0, aimX: 0, aimY: 0 };
    const prevInput = prevInputs[playerId] ?? { buttons: 0, aimX: 0, aimY: 0 };

    // Movement with edge detection for jump
    processMovement(player, input, prevInput);

    // Shooting
    if (input.buttons & 8) { // SHOOT
      fireWeapon(next, player, input);
    }

    // Physics
    applyGravity(player);
    applyVelocity(player);
    resolveCollisions(player, next.arena, /* map platforms */);
  }

  // Projectiles (move, check hits, decrement lifetime)
  updateProjectiles(next);
  checkHits(next);

  // Per-tick updates
  checkWeaponPickups(next);     // includes respawn timer decrement
  updateStomp(next, inputs, prevInputs);
  updateArenaShrink(next);
  checkRoundEnd(next);

  return next;
}
```

### AABB Collision Pattern (physics.ts)

```typescript
export function aabbOverlap(a: AABB, b: AABB): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function resolveAABBCollision(player: PlayerState, platform: AABB): void {
  const px = player.x;
  const py = player.y;
  const pw = PLAYER_WIDTH;
  const ph = PLAYER_HEIGHT;

  // Calculate overlap on each axis
  const overlapLeft = (px + pw) - platform.x;
  const overlapRight = (platform.x + platform.w) - px;
  const overlapTop = (py + ph) - platform.y;
  const overlapBottom = (platform.y + platform.h) - py;

  // Find minimum overlap axis (minimum translation vector)
  const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

  if (minOverlap === overlapTop) {
    // Landing on top of platform
    player.y = platform.y - ph;
    player.vy = 0;
    player.grounded = true;
    player.doubleJumpAvailable = true;
    player.wallSliding = false;
  } else if (minOverlap === overlapBottom) {
    // Bonking head on bottom
    player.y = platform.y + platform.h;
    player.vy = 0;
  } else if (minOverlap === overlapLeft) {
    // Hitting left side of platform
    player.x = platform.x - pw;
    player.vx = 0;
    player.wallDirection = 1;
  } else if (minOverlap === overlapRight) {
    // Hitting right side of platform
    player.x = platform.x + platform.w;
    player.vx = 0;
    player.wallDirection = -1;
  }
}
```

### Determinism Rules

The sim MUST follow these rules to guarantee determinism:

1. **No `Math.random()`** — if randomness is needed (e.g., SMG spread), use a seeded PRNG (e.g., mulberry32) initialized with a seed from the match start.
2. **No `Date.now()`** — all timing is tick-based.
3. **No floating-point ambiguity** — use consistent operation order. Avoid expressions that could produce different results due to FP evaluation order across platforms. When in doubt, break into explicit steps.
4. **No object iteration order dependency** — use arrays or `Map` with consistent insertion order.
5. **Immutable step** — `step()` must return a new state, not mutate the input (use `structuredClone` or manual deep copy).

---

## Open Questions

- [x] ~~Should the Pistol have limited ammo or remain infinite?~~ **Resolved: Infinite. Default pistol is always available for accessibility.**
- [ ] Exact map layout for the first arena — platform positions, heights, weapon spawn positions. Need a level design sketch.
- [ ] Should projectiles have gravity (arcing) or travel in straight lines? (Current: straight lines for all weapons — simpler hit detection)
- [ ] Confirm stomp mechanic is in MVP scope or deferred. (SCOPE.md says "should-have")
- [x] ~~Seeded PRNG implementation~~ **Resolved: Mulberry32 (matches Chickenz). Used for shotgun spread jitter, stomp auto-run direction, respawn point selection.**
- [x] ~~Should weapon pickups respawn?~~ **Resolved: Yes, 300-tick (5s) respawn timer with weapon type rotation. Matches Chickenz.**
- [ ] Exact platform tileset collision — are platforms all axis-aligned rectangles or do we need slopes? (Recommend: AABB only for MVP)

---

## Notes

- The Chickenz reference project (github.com/AshFrancis/chickenz) uses a similar shared sim architecture. Study its `packages/sim/` for patterns, but MoveShot's sim should be written from scratch to avoid licensing issues and to fit our specific mechanics.
- **No sub-steps.** Chickenz uses a single `step()` per tick at 60Hz with no sub-stepping. We adopt this — it's proven sufficient.
- The `step()` function takes both `inputs` and `prevInputs` for edge-triggered jump detection (press-to-jump, not hold-to-jump). This matches Chickenz's pattern.
- **Seeded PRNG (Mulberry32):** Used for shotgun spread jitter, stomp auto-run direction, and respawn point selection. State carried in `rngState` field of `GameState`. Function signature: `prngNext(state: number): [value: number, nextState: number]`.
- **Death linger timer:** After the final kill, the game continues for 30 ticks (0.5s) before `matchOver` is set. Winner can still move and projectiles still travel. This lets players see the killing blow play out.
- **Deliberate differences from Chickenz:** We keep our own values for gravity (0.6), wall slide (reduced gravity), wall jump (6.0/-10.5), weapon stats, arena size (800x600), infinite default pistol, mouse aim (world coords), and gradual kill wall damage. These are design choices, not errors.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
