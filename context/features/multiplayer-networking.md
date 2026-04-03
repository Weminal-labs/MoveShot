# Feature: Multiplayer Networking

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

Real-time multiplayer infrastructure for MoveShot using Colyseus.js. This feature covers the entire networking stack: Colyseus room lifecycle (lobby, matchmaking, match rooms), the WebSocket protocol between client and server, client-side prediction with server reconciliation, server-authoritative simulation, matchmaking (quickplay queue and room codes), latency compensation (interpolation and position correction smoothing), and bot AI for testing. The server runs the canonical `@arena/sim` simulation at 60Hz, and clients run a local copy for prediction, reconciling with authoritative state every tick. All gameplay state flows through this networking layer.

---

## Users

- **Players** — connect to the game server via WebSocket. They experience matchmaking, real-time gameplay, and match results. Good networking means the game feels responsive even with 50-150ms latency.
- **Server operator** — deploys and monitors the Colyseus server. Needs observability into room counts, player counts, tick performance, and error rates.
- **Developers** — build on top of the networking protocol to add new message types, state fields, and room logic. Need clear protocol documentation and type-safe message definitions.

---

## User Stories

- As a **player**, I want to click "Quick Play" and be matched with an opponent within 10 seconds so that I can start playing fast.
- As a **player**, I want to create a room code and share it with a friend so that we can play a private match together.
- As a **player**, I want the game to feel responsive even on a 100ms connection so that network latency doesn't ruin the experience.
- As a **player**, I want to see my opponent's movements smoothly without teleporting so that I can aim and react accurately.
- As a **player**, I want to practice against a bot when no opponent is available so that I can learn the controls and weapons.
- As a **player**, I want to be notified if my connection drops and given a chance to reconnect so that I don't auto-lose from a brief interruption.
- As a **developer**, I want all network messages to be type-safe and documented so that adding new features doesn't introduce protocol mismatches.
- As a **developer**, I want the server to enforce all game rules so that a modified client cannot cheat.

---

## Behaviour

### Happy Path

#### Connection Flow
1. Client loads the game in the browser. React app initializes. No WebSocket connection yet.
2. Player clicks "Quick Play" or "Create Room" or enters a room code.
3. Client creates a Colyseus `Client` instance pointing to the game server URL (e.g., `wss://arena-server.example.com`).
4. Client calls `client.joinOrCreate("match", { username, walletAddress })` for quickplay, or `client.create("match", { username, walletAddress, private: true })` for a private room, or `client.joinById(roomId, { username, walletAddress })` for a room code.
5. Colyseus server creates or finds a `MatchRoom`. The `onJoin` handler fires. Player is added to the room state.
6. Client receives the initial room state via Colyseus state sync. The lobby UI renders showing connected players.

#### Matchmaking — Quickplay
1. Player clicks "Quick Play". Client sends a `joinOrCreate("match", { mode: "quickplay", username, walletAddress })` request.
2. Server's `MatchRoom.onAuth()` validates the request (username length, wallet address format if provided).
3. If an existing room has 1 player waiting, the new player joins that room. If no room is available, a new `MatchRoom` is created with the player as Player 1.
4. When the room reaches 2 players, matchmaking is complete. Server sets `state.matchPhase = "countdown"` and begins the 3-second countdown.
5. If a player has been waiting for 15 seconds with no opponent, the server offers a bot match: sends a `bot_offer` message. If the player accepts (or auto-accepts after 5 more seconds), a `BotAI` player joins the room.

#### Matchmaking — Room Codes
1. Player clicks "Create Room". Client sends `client.create("match", { mode: "private", username, walletAddress })`.
2. Server creates a `MatchRoom` with `private: true` and a 6-character alphanumeric room code (derived from Colyseus room ID).
3. Server sends the room code to Player 1 via a `room_code` message. Player 1 shares this code externally (copy button in UI).
4. Player 2 enters the room code in the "Join Room" input. Client sends `client.joinById(roomCode, { username, walletAddress })`.
5. Player 2 joins. Same flow as quickplay from this point.

#### Server-Authoritative Game Loop
1. When the match countdown completes, the server initializes the `@arena/sim` `GameState` via `createInitialState(mapData, player1Id, player2Id)`.
2. Server starts a 60Hz game loop using `setInterval` at ~16.67ms intervals.
3. Each tick:
   a. Server reads the latest `InputState` received from each client (stored in a `Map<string, InputState>`).
   b. Server calls `step(currentState, inputs)` from `@arena/sim`.
   c. Server updates the Colyseus room state with the new `GameState`.
   d. Colyseus automatically broadcasts state changes to all clients via its binary patch protocol.
4. When a round ends (detected by `step()` setting `roundPhase = "ended"`), the server pauses the game loop during intermission, then reinitializes for the next round.
5. When the match ends (`matchPhase = "ended"`), the server finalizes results, sends a `match_end` message with stats, and prepares for room disposal.

#### Client Input Handling
1. Client captures keyboard and mouse input every frame (Phaser's input system).
2. Input is encoded as an `InputState`: a `buttons` bitmask (LEFT=1, RIGHT=2, JUMP=4, SHOOT=8, INTERACT=16) and `aimX`/`aimY` (mouse world coordinates).
3. Client only sends an input message to the server **when the input changes** (not every frame). This reduces bandwidth. If the player holds RIGHT and doesn't change anything, only one message is sent when RIGHT is first pressed.
4. Client sends: `room.send("input", { buttons, aimX, aimY, tick })` where `tick` is the client's current predicted tick number. **Tick-tagged inputs:** if the input is for a future tick (up to 120 ticks ahead), server queues it in `inputQueues` and applies it at the exact target tick. This prevents "phantom edges" where an input edge (e.g., jump press) is applied at the wrong tick.
5. Server receives the input and stores it. The server tracks both **current and previous inputs** per player for edge detection (e.g., press-to-jump). Missing input rule: if no input received for a tick, reuse the previous tick's input.

#### Client-Side Prediction
1. Client maintains its own local `GameState` and runs `step()` locally every frame (synchronized to 60Hz).
2. When the client presses a key, the local sim immediately applies the input. The player sees instant response.
3. Client stores a buffer of recent inputs with their tick numbers: `inputBuffer: Array<{ tick: number, input: InputState }>`.
4. When the client receives an authoritative state from the server (tagged with the server's tick number):
   a. Client finds the server tick in its input buffer.
   b. Client sets its local state to the server state.
   c. Client **replays** all inputs from the server tick to the current predicted tick, calling `step()` for each replayed tick with the stored inputs. **For the opponent, uses `lastRemoteInput`** (the opponent's last known buttons extracted from server state) instead of null input. This dramatically reduces prediction divergence.
   d. This produces a "reconciled" state that accounts for both server authority and local inputs that the server hasn't processed yet.
5. If the reconciled position differs from the previously predicted position by more than a threshold, the client smoothly interpolates toward the corrected position rather than snapping (see Position Correction below).

#### Position Correction Smoothing
1. After reconciliation, if the difference between predicted position and reconciled position is **less than 2px**, snap directly (imperceptible).
2. If the difference is **2-15px**, apply exponential blending: `displayPos = lerp(displayPos, reconciledPos, 0.3)` each frame. This smooths out minor corrections over ~5 frames.
3. If the difference is **greater than 15px**, hard-snap to the reconciled position. A >15px discrepancy indicates a serious desync (e.g., the server rejected a movement).
4. The 15px cap prevents rubber-banding that would be disorienting to the player.
5. Position correction only applies to the **local player**. The opponent's position is always taken directly from server state (with interpolation for smoothness).

#### Opponent Interpolation
1. The opponent's position arrives from the server at 60Hz. Due to network jitter, updates may arrive unevenly.
2. Client maintains a **two-frame interpolation buffer** for the opponent. It renders the opponent at a position between the second-most-recent and most-recent server states.
3. Interpolation factor: `t = timeSinceLastUpdate / (1000 / 60)`. Opponent position = `lerp(prevState, currentState, clamp(t, 0, 1))`.
4. This introduces ~16-33ms of visual latency for the opponent but produces smooth movement without jitter.

#### Room Lifecycle
1. **Created:** `onCreate(options)` — initialize room state schema, set room metadata (mode, map, private flag).
2. **Player joins:** `onJoin(client, options)` — validate options, add player to state, check if room is full (2 players).
3. **Room full:** Start countdown. Initialize sim. Begin game loop.
4. **Input received:** `onMessage("input", ...)` — store input in the current-inputs map.
5. **Player leaves:** `onLeave(client, consented)` — if consented (they quit), forfeit. If not consented (disconnect), start a 5-second reconnection timer.
6. **Reconnection:** If a disconnected player reconnects within 5 seconds via `client.reconnect(roomId, sessionId)`, they resume. Their stored inputs continue from where they left off.
7. **Match end:** Send `match_end` message with full results. Start a 10-second countdown to room disposal (allows clients to read results).
8. **Disposed:** `onDispose()` — clean up. Room is removed from Colyseus.

### Edge Cases & Rules

- **Player disconnects mid-match:** Server starts a 5-second reconnection window. Opponent sees a "Opponent disconnected — waiting..." message. If reconnection fails, disconnected player forfeits all remaining rounds.
- **Both players disconnect:** Room is disposed after 10 seconds. Match is recorded as abandoned (no winner).
- **Input arrives for future tick:** Server queues it in `inputQueues` and applies it at the target tick (up to 120 ticks ahead). This supports tick-tagged inputs for precise input alignment.
- **Input arrives for past tick:** Server applies it to the current tick (best effort). No rewinding.
- **Server tick takes longer than 16.67ms:** The server logs a warning. If it happens consistently (>5% of ticks), the server reduces the tick rate to 30Hz temporarily and notifies clients.
- **Client WebSocket drops without close frame:** Colyseus's built-in ping/pong detects the dead connection after ~5 seconds. `onLeave` fires with `consented = false`.
- **Room code collision:** Colyseus room IDs are unique. The 6-character display code is derived from the room ID. In the astronomically unlikely event of a display code collision, the second player gets an error and is told to retry.
- **Bot match:** Bot inputs are generated by `BotAI` class that feeds synthetic `InputState` objects into the sim. The bot never connects via WebSocket; it's a server-side virtual player.
- **Client ahead of server:** Client prediction can be at most 10 ticks ahead of the last received server state. If it gets further ahead (e.g., server lag), client pauses prediction until server catches up.
- **Colyseus state patch too large:** If the full state exceeds 10KB per tick (shouldn't happen with 2 players and <50 projectiles), switch from automatic state sync to manual snapshots via `room.send()`.

---

## Connections

- **Depends on:** `core-gameplay` (the server runs `@arena/sim`'s `step()` function every tick)
- **Triggers:** `game-client-ui` (client receives state and renders it), `wallet-integration` (match results are submitted on-chain after `match_end`)
- **Shares data with:** `@arena/sim/types.ts` for `GameState`, `InputState`, `PlayerState`. The server's Colyseus state schema mirrors the sim's `GameState`.

---

## MVP vs Full Version

| Aspect                | MVP (v1)                                                      | Full Version                                                       |
|-----------------------|---------------------------------------------------------------|--------------------------------------------------------------------|
| Matchmaking           | Quickplay (first available) + room codes                      | + Skill-based matchmaking (ELO), region-based, ranked queues       |
| Player count          | 1v1 only                                                      | 1v1, FFA (4 players), 2v2 teams                                   |
| Reconnection          | 5-second window, forfeit on failure                           | Longer window, state replay on reconnect, spectator fallback       |
| Bot AI                | Basic: random movement, shoot toward player                   | Advanced: difficulty levels, weapon preference, dodge/predict       |
| Latency compensation  | Client prediction + interpolation                             | + Lag compensation (server rewinds for hit detection)               |
| Tick rate             | Fixed 60Hz                                                    | Adaptive tick rate based on server load                             |
| Server scaling        | Single Colyseus process                                       | Colyseus cluster with Redis pub/sub, geographic distribution        |
| Spectators            | Not supported                                                 | Up to 10 spectators per room with delay                             |
| Anti-cheat            | Server authority only                                         | + Input pattern analysis, speed detection, replay flagging           |
| State sync            | Colyseus automatic binary patches                             | + Delta compression, priority-based updates                          |
| Chat                  | Not supported                                                 | In-lobby text chat, quick emotes during match                       |

---

## Security Considerations

- **Server authority is absolute:** The server runs the canonical sim. Clients submit inputs only. A modified client cannot send "I'm at position X" or "my HP is 100" — the server determines all state.
- **Input validation:** Server validates every input message: `buttons` must be a valid bitmask (0-31), `aimX`/`aimY` must be finite numbers within arena bounds, `tick` must be a reasonable number (not negative, not >120 ticks ahead of server). Invalid inputs are silently dropped.
- **Rate limiting inputs:** Server accepts at most 1 input message per tick per client (60/second). Excess messages are dropped. This prevents input flooding.
- **WebSocket authentication:** `onAuth(client, options)` validates the player's session. For MVP, this is a username + optional wallet address. Post-MVP, this should include a signed challenge to verify wallet ownership.
- **Room code brute force:** Room codes are 6 alphanumeric characters (2.1 billion possibilities). Colyseus also requires the room to exist and accept joins. Rate limiting on join attempts (5 per minute per IP) prevents brute force.
- **No sensitive data in state:** Room state contains only gameplay data (positions, HP, weapons). Wallet addresses are stored in room metadata, not broadcast to opponents.
- **DDoS resilience:** Cloudflare Workers + Durable Objects provide built-in DDoS protection at the edge. The Colyseus process is not directly exposed to the internet.
- **Bot impersonation:** Bot players are flagged in room state (`isBot: true`). Matches against bots are recorded separately on-chain (or not at all) to prevent stat inflation.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T56    | `[ ]`  | Set up `services/server/` package: `package.json` with colyseus, `@arena/sim`, express dependencies. `tsconfig.json`. Basic `index.ts` with Colyseus `Server` initialization listening on port 2567. |
| T57    | `[ ]`  | Define `services/server/protocol.ts`: all client-to-server and server-to-client message types as TypeScript interfaces. Export message type string constants. |
| T58    | `[ ]`  | Implement `services/server/MatchRoom.ts`: Colyseus `Room` subclass with state schema mirroring `GameState`. Implement `onCreate`, `onJoin`, `onLeave`, `onDispose`. Define Colyseus `Schema` classes for `PlayerSchema`, `ProjectileSchema`, `WeaponPickupSchema`, `ArenaSchema`. |
| T59    | `[ ]`  | Implement the server game loop in `MatchRoom`: 60Hz `setInterval`, read stored inputs, call `step()` from `@arena/sim`, update room state schema from returned `GameState`. Handle round transitions and match end. |
| T60    | `[ ]`  | Implement input handling in `MatchRoom`: register `onMessage("input", ...)` handler, validate input (bitmask range, aim coordinates, tick number), store in `currentInputs` map, rate limit to 1 per tick per client. |
| T61    | `[ ]`  | Implement quickplay matchmaking: `filterBy` metadata to find rooms with 1 player, `joinOrCreate` logic. When room reaches 2 players, trigger countdown and match start. 15-second timeout offers bot match. |
| T62    | `[ ]`  | Implement private room / room code system: `onCreate` with `private: true` generates a 6-character alphanumeric code from room ID. `room_code` message sent to creator. Join-by-code via `joinById`. |
| T63    | `[ ]`  | Implement client-side Colyseus connection in `apps/client/src/networking/ColyseusClient.ts`: `Client` instance, `joinQuickplay()`, `createPrivateRoom()`, `joinByCode(code)` methods. Event emitters for state updates. |
| T64    | `[ ]`  | Implement client-side prediction in `apps/client/src/networking/Prediction.ts`: local sim state, input buffer with tick stamps, `predict(input)` method that runs local `step()`, `reconcile(serverState, serverTick)` method that replays buffered inputs from server tick to present. |
| T65    | `[ ]`  | Implement position correction smoothing in prediction module: <2px snap, 2-15px exponential blend (factor 0.3), >15px hard snap. Apply only to local player. Track correction magnitude for debug overlay. |
| T66    | `[ ]`  | Implement opponent interpolation in `apps/client/src/networking/Interpolation.ts`: two-frame buffer for remote player state, `lerp` between previous and current server positions based on time since last update. |
| T67    | `[ ]`  | Implement disconnection handling: server-side 5-second reconnection window in `onLeave`, `allowReconnection(client, 5)`. Client-side reconnection attempt on WebSocket close. Forfeit logic if reconnection fails. |
| T68    | `[ ]`  | Implement `services/server/BotAI.ts`: basic bot that generates `InputState` each tick. Behaviour: move toward opponent, jump when near platforms, shoot when opponent is in line of sight. Difficulty: intentional 10-tick reaction delay to make it beatable. |
| T69    | `[ ]`  | Write integration tests for networking: test room creation, quickplay matching (2 clients join same room), input processing round-trip, state synchronization, disconnection/reconnection, match completion. Use Colyseus testing utilities. |

---

## Implementation Guide

### Package Structure

```
services/server/
  package.json          # name: "@arena/server", deps: colyseus, @arena/sim, express, @colyseus/monitor
  tsconfig.json
  src/
    index.ts            # Server entry point: create Colyseus Server, define rooms, listen on port
    MatchRoom.ts        # Main game room: state, lifecycle, game loop
    LobbyRoom.ts        # Optional: global lobby for player presence (stretch goal)
    matchmaking.ts      # Quickplay queue logic, bot offer timeout
    protocol.ts         # Message type definitions and constants
    BotAI.ts            # Bot input generator
    schemas/
      GameSchema.ts     # Colyseus Schema classes mirroring @arena/sim types
  tests/
    MatchRoom.test.ts
    matchmaking.test.ts
```

### Colyseus State Schema (schemas/GameSchema.ts)

```typescript
import { Schema, MapSchema, ArraySchema, type } from "@colyseus/schema";

export class PlayerSchema extends Schema {
  @type("string") id: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") vx: number = 0;
  @type("number") vy: number = 0;
  @type("number") hp: number = 100;
  @type("boolean") grounded: boolean = false;
  @type("boolean") alive: boolean = true;
  @type("boolean") facingRight: boolean = true;
  @type("string") weapon: string = "pistol";
  @type("number") weaponCooldown: number = 0;
  @type("number") roundsWon: number = 0;
  @type("string") username: string = "";
  @type("boolean") isBot: boolean = false;
}

export class ProjectileSchema extends Schema {
  @type("string") id: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("number") vx: number = 0;
  @type("number") vy: number = 0;
  @type("string") ownerId: string = "";
  @type("string") weapon: string = "pistol";
  @type("number") damage: number = 0;
  @type("boolean") alive: boolean = true;
}

export class WeaponPickupSchema extends Schema {
  @type("string") id: string = "";
  @type("number") x: number = 0;
  @type("number") y: number = 0;
  @type("string") weapon: string = "pistol";
  @type("boolean") alive: boolean = true;
}

export class ArenaSchema extends Schema {
  @type("number") leftWall: number = 0;
  @type("number") rightWall: number = 800;
  @type("boolean") shrinking: boolean = false;
}

export class GameStateSchema extends Schema {
  @type("number") tick: number = 0;
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type([ ProjectileSchema ]) projectiles = new ArraySchema<ProjectileSchema>();
  @type([ WeaponPickupSchema ]) weaponPickups = new ArraySchema<WeaponPickupSchema>();
  @type(ArenaSchema) arena = new ArenaSchema();
  @type("string") roundPhase: string = "lobby";
  @type("string") matchPhase: string = "lobby";
  @type("number") currentRound: number = 1;
  @type("string") roundWinner: string = "";
  @type("string") matchWinner: string = "";
}
```

### MatchRoom Implementation Pattern (MatchRoom.ts)

```typescript
import { Room, Client } from "colyseus";
import { GameStateSchema, PlayerSchema } from "./schemas/GameSchema";
import { step, createInitialState, GameState, InputState } from "@arena/sim";

export class MatchRoom extends Room<GameStateSchema> {
  maxClients = 2;
  private simState: GameState | null = null;
  private currentInputs: Map<string, InputState> = new Map();
  private prevInputs: Map<string, InputState> = new Map();
  private inputQueues: Map<string, Array<{ tick: number; input: InputState }>> = new Map();
  private lastRemoteButtons: Map<string, number> = new Map(); // for client prediction hints
  private gameLoop: NodeJS.Timeout | null = null;
  private botAI: BotAI | null = null;

  onCreate(options: any) {
    this.setState(new GameStateSchema());

    // Set room metadata for matchmaking filterBy
    this.setMetadata({
      mode: options.mode || "quickplay",
      private: options.private || false,
    });

    // Register input handler
    this.onMessage("input", (client, data) => {
      this.handleInput(client.sessionId, data);
    });

    // Register ready handler
    this.onMessage("ready", (client) => {
      this.handleReady(client.sessionId);
    });
  }

  onJoin(client: Client, options: any) {
    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.username = options.username || `Player${this.clients.length}`;
    this.state.players.set(client.sessionId, player);

    // Check if room is full — start match
    if (this.clients.length === 2) {
      this.startMatch();
    }
  }

  onLeave(client: Client, consented: boolean) {
    if (consented) {
      // Player intentionally left — forfeit
      this.forfeit(client.sessionId);
    } else {
      // Unexpected disconnect — allow reconnection
      this.allowReconnection(client, 5).then(() => {
        // Reconnected — do nothing, they resume
      }).catch(() => {
        // Failed to reconnect — forfeit
        this.forfeit(client.sessionId);
      });
    }
  }

  private handleInput(sessionId: string, data: any) {
    // Validate input
    const buttons = typeof data.buttons === "number" ? data.buttons & 0x1F : 0;
    const aimX = typeof data.aimX === "number" && isFinite(data.aimX) ? data.aimX : 0;
    const aimY = typeof data.aimY === "number" && isFinite(data.aimY) ? data.aimY : 0;
    const input: InputState = { buttons, aimX, aimY };

    // Support tick-tagged inputs for precise alignment
    const targetTick = typeof data.tick === "number" ? data.tick : -1;
    if (targetTick > 0 && this.simState && targetTick > this.simState.tick
        && targetTick <= this.simState.tick + 120) {
      // Queue for future tick
      if (!this.inputQueues.has(sessionId)) this.inputQueues.set(sessionId, []);
      this.inputQueues.get(sessionId)!.push({ tick: targetTick, input });
    } else {
      this.currentInputs.set(sessionId, input);
    }
  }

  private startMatch() {
    // Lock room
    this.lock();

    // Initialize sim
    const playerIds = Array.from(this.state.players.keys());
    this.simState = createInitialState(playerIds[0], playerIds[1]);

    // Start 60Hz game loop
    this.gameLoop = setInterval(() => this.tick(), 1000 / 60);
  }

  private tick() {
    if (!this.simState) return;

    // Apply any queued tick-tagged inputs for this tick
    for (const [id, queue] of this.inputQueues) {
      const idx = queue.findIndex(q => q.tick === this.simState!.tick + 1);
      if (idx !== -1) {
        this.currentInputs.set(id, queue[idx].input);
        queue.splice(idx, 1);
      }
    }

    // Collect inputs (including bot if present)
    const inputs: Record<string, InputState> = {};
    const prevInputs: Record<string, InputState> = {};
    for (const [id, input] of this.currentInputs) {
      inputs[id] = input;
      prevInputs[id] = this.prevInputs.get(id) ?? { buttons: 0, aimX: 0, aimY: 0 };
    }
    if (this.botAI) {
      inputs[this.botAI.id] = this.botAI.getInput(this.simState);
      prevInputs[this.botAI.id] = this.prevInputs.get(this.botAI.id) ?? { buttons: 0, aimX: 0, aimY: 0 };
    }

    // Step sim with both current and previous inputs (for edge detection)
    this.simState = step(this.simState, inputs, prevInputs);

    // Store current as previous for next tick
    for (const [id, input] of Object.entries(inputs)) {
      this.prevInputs.set(id, input);
    }

    // Sync sim state to Colyseus schema
    this.syncState(this.simState);

    // Check match end
    if (this.simState.matchPhase === "ended") {
      this.endMatch();
    }
  }

  private syncState(sim: GameState) {
    this.state.tick = sim.tick;
    this.state.roundPhase = sim.roundPhase;
    this.state.matchPhase = sim.matchPhase;
    this.state.currentRound = sim.currentRound;
    this.state.roundWinner = sim.roundWinner || "";
    this.state.matchWinner = sim.matchWinner || "";
    this.state.arena.leftWall = sim.arena.leftWall;
    this.state.arena.rightWall = sim.arena.rightWall;
    this.state.arena.shrinking = sim.arena.shrinking;

    // Sync players
    for (const [id, simPlayer] of Object.entries(sim.players)) {
      const schemaPlayer = this.state.players.get(id);
      if (schemaPlayer) {
        schemaPlayer.x = simPlayer.x;
        schemaPlayer.y = simPlayer.y;
        schemaPlayer.vx = simPlayer.vx;
        schemaPlayer.vy = simPlayer.vy;
        schemaPlayer.hp = simPlayer.hp;
        schemaPlayer.grounded = simPlayer.grounded;
        schemaPlayer.alive = simPlayer.alive;
        schemaPlayer.facingRight = simPlayer.facingRight;
        schemaPlayer.weapon = simPlayer.weapon;
        schemaPlayer.weaponCooldown = simPlayer.weaponCooldown;
        schemaPlayer.roundsWon = simPlayer.roundsWon;
      }
    }

    // Sync projectiles (clear and rebuild — simple for MVP)
    this.state.projectiles.clear();
    for (const proj of sim.projectiles) {
      if (!proj.alive) continue;
      const schema = new ProjectileSchema();
      schema.id = proj.id;
      schema.x = proj.x;
      schema.y = proj.y;
      schema.vx = proj.vx;
      schema.vy = proj.vy;
      schema.ownerId = proj.ownerId;
      schema.weapon = proj.weapon;
      schema.damage = proj.damage;
      schema.alive = proj.alive;
      this.state.projectiles.push(schema);
    }

    // Sync weapon pickups similarly
    this.state.weaponPickups.clear();
    for (const pickup of sim.weaponPickups) {
      if (!pickup.alive) continue;
      const schema = new WeaponPickupSchema();
      schema.id = pickup.id;
      schema.x = pickup.x;
      schema.y = pickup.y;
      schema.weapon = pickup.weapon;
      schema.alive = pickup.alive;
      this.state.weaponPickups.push(schema);
    }
  }

  private endMatch() {
    if (this.gameLoop) {
      clearInterval(this.gameLoop);
      this.gameLoop = null;
    }

    // Send match results to clients
    this.broadcast("match_end", {
      winner: this.simState?.matchWinner,
      scores: this.simState?.scores,
      // Additional stats for on-chain recording
    });

    // Dispose room after 10 seconds
    this.clock.setTimeout(() => this.disconnect(), 10000);
  }

  private forfeit(sessionId: string) {
    // The other player wins all remaining rounds
    if (this.simState) {
      const otherPlayer = Object.keys(this.simState.players).find(id => id !== sessionId);
      if (otherPlayer) {
        this.simState.matchWinner = otherPlayer;
        this.simState.matchPhase = "ended";
        this.syncState(this.simState);
        this.endMatch();
      }
    }
  }

  onDispose() {
    if (this.gameLoop) {
      clearInterval(this.gameLoop);
    }
  }
}
```

### Client Networking Module (apps/client/src/networking/ColyseusClient.ts)

```typescript
import * as Colyseus from "colyseus.js";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "ws://localhost:2567";

class ColyseusManager {
  private client: Colyseus.Client;
  private room: Colyseus.Room | null = null;
  private listeners: Map<string, Set<Function>> = new Map();

  constructor() {
    this.client = new Colyseus.Client(SERVER_URL);
  }

  async joinQuickplay(username: string, walletAddress?: string) {
    this.room = await this.client.joinOrCreate("match", {
      mode: "quickplay",
      username,
      walletAddress,
    });
    this.setupRoomListeners();
    return this.room;
  }

  async createPrivateRoom(username: string, walletAddress?: string) {
    this.room = await this.client.create("match", {
      mode: "private",
      private: true,
      username,
      walletAddress,
    });
    this.setupRoomListeners();
    return this.room;
  }

  async joinByCode(code: string, username: string, walletAddress?: string) {
    this.room = await this.client.joinById(code, {
      username,
      walletAddress,
    });
    this.setupRoomListeners();
    return this.room;
  }

  sendInput(input: { buttons: number; aimX: number; aimY: number }) {
    if (this.room) {
      this.room.send("input", input);
    }
  }

  private setupRoomListeners() {
    if (!this.room) return;

    this.room.onStateChange((state) => {
      this.emit("stateChange", state);
    });

    this.room.onMessage("match_end", (data) => {
      this.emit("matchEnd", data);
    });

    this.room.onMessage("room_code", (data) => {
      this.emit("roomCode", data.code);
    });

    this.room.onError((code, message) => {
      this.emit("error", { code, message });
    });

    this.room.onLeave((code) => {
      this.emit("leave", code);
    });
  }

  // Simple event emitter
  on(event: string, callback: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  off(event: string, callback: Function) {
    this.listeners.get(event)?.delete(callback);
  }

  private emit(event: string, data?: any) {
    this.listeners.get(event)?.forEach(cb => cb(data));
  }

  disconnect() {
    this.room?.leave();
    this.room = null;
  }
}

export const colyseusManager = new ColyseusManager();
```

### Client-Side Prediction Pattern (apps/client/src/networking/Prediction.ts)

```typescript
import { step, GameState, InputState } from "@arena/sim";

interface BufferedInput {
  tick: number;
  input: InputState;
}

export class PredictionManager {
  private localState: GameState | null = null;
  private inputBuffer: BufferedInput[] = [];
  private lastServerTick: number = 0;
  private displayOffset = { x: 0, y: 0 }; // For smooth correction

  /**
   * Called every client frame. Applies local input and advances sim.
   */
  predict(input: InputState, localPlayerId: string): GameState | null {
    if (!this.localState) return null;

    // Store input in buffer
    this.inputBuffer.push({ tick: this.localState.tick, input });

    // Trim old inputs (keep last 120 = 2 seconds)
    if (this.inputBuffer.length > 120) {
      this.inputBuffer = this.inputBuffer.slice(-120);
    }

    // Step local sim
    this.localState = step(this.localState, {
      [localPlayerId]: input,
    });

    return this.localState;
  }

  /**
   * Called when authoritative server state arrives.
   * Reconciles by replaying buffered inputs from server tick forward.
   */
  reconcile(serverState: GameState, localPlayerId: string): GameState {
    const serverTick = serverState.tick;
    this.lastServerTick = serverTick;

    // Store predicted position before reconciliation
    const prevX = this.localState?.players[localPlayerId]?.x ?? 0;
    const prevY = this.localState?.players[localPlayerId]?.y ?? 0;

    // Start from server state
    let reconciledState = structuredClone(serverState);

    // Replay all inputs after server tick
    const futureInputs = this.inputBuffer.filter(b => b.tick > serverTick);
    for (const buffered of futureInputs) {
      reconciledState = step(reconciledState, {
        [localPlayerId]: buffered.input,
      });
    }

    // Calculate correction delta
    const newX = reconciledState.players[localPlayerId]?.x ?? 0;
    const newY = reconciledState.players[localPlayerId]?.y ?? 0;
    const dx = Math.abs(newX - prevX);
    const dy = Math.abs(newY - prevY);
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > 15) {
      // Hard snap — major desync
      this.displayOffset = { x: 0, y: 0 };
    } else if (distance > 2) {
      // Smooth correction — store offset to blend over frames
      this.displayOffset = { x: prevX - newX, y: prevY - newY };
    }
    // <2px: no correction needed

    this.localState = reconciledState;
    return reconciledState;
  }

  /**
   * Called every render frame to get display position with smoothing applied.
   */
  getDisplayOffset(): { x: number; y: number } {
    // Exponential decay toward zero
    this.displayOffset.x *= 0.7; // blend factor
    this.displayOffset.y *= 0.7;

    // Zero out tiny offsets
    if (Math.abs(this.displayOffset.x) < 0.5) this.displayOffset.x = 0;
    if (Math.abs(this.displayOffset.y) < 0.5) this.displayOffset.y = 0;

    return { ...this.displayOffset };
  }

  setServerState(state: GameState) {
    if (!this.localState) {
      this.localState = structuredClone(state);
    }
  }
}
```

### Protocol Message Types (services/server/protocol.ts)

```typescript
// Client → Server messages
export const MSG_INPUT = "input";
export const MSG_READY = "ready";
export const MSG_SET_USERNAME = "set_username";

// Server → Client messages
export const MSG_MATCH_END = "match_end";
export const MSG_ROOM_CODE = "room_code";
export const MSG_BOT_OFFER = "bot_offer";
export const MSG_ERROR = "error";

// Client → Server payloads
export interface InputMessage {
  buttons: number;     // bitmask: LEFT=1, RIGHT=2, JUMP=4, SHOOT=8, INTERACT=16
  aimX: number;
  aimY: number;
  tick?: number;       // client's predicted tick (for reconciliation reference)
}

export interface SetUsernameMessage {
  username: string;    // max 16 chars, alphanumeric + underscore
}

// Server → Client payloads
export interface MatchEndMessage {
  winner: string;                          // session ID of winner, or "" for draw
  scores: Record<string, number>;          // session ID → rounds won
  stats: {
    [playerId: string]: {
      damageDealt: number;
      weaponsUsed: string[];
      roundsWon: number;
    };
  };
  matchId: string;                         // unique match ID for on-chain recording
}

export interface RoomCodeMessage {
  code: string;                            // 6-character alphanumeric room code
}

export interface BotOfferMessage {
  timeoutSeconds: number;                  // seconds until auto-accept
}

export interface ErrorMessage {
  code: string;
  message: string;
}
```

### BotAI Pattern (services/server/BotAI.ts)

```typescript
import { GameState, InputState } from "@arena/sim";

export class BotAI {
  readonly id: string;
  readonly username: string = "BOT-Soldier";
  readonly isBot = true;
  private reactionDelay = 10; // ticks of "thinking" before reacting
  private lastDecisionTick = 0;
  private currentInput: InputState = { buttons: 0, aimX: 0, aimY: 0 };

  constructor(id: string) {
    this.id = id;
  }

  getInput(state: GameState): InputState {
    // Only recalculate every reactionDelay ticks
    if (state.tick - this.lastDecisionTick < this.reactionDelay) {
      return this.currentInput;
    }
    this.lastDecisionTick = state.tick;

    const bot = state.players[this.id];
    const opponent = Object.values(state.players).find(p => p.id !== this.id);
    if (!bot || !opponent || !bot.alive || !opponent.alive) {
      return { buttons: 0, aimX: 0, aimY: 0 };
    }

    let buttons = 0;

    // Move toward opponent
    if (opponent.x > bot.x + 50) buttons |= 2;       // RIGHT
    else if (opponent.x < bot.x - 50) buttons |= 1;  // LEFT

    // Jump if below opponent or near platform edge
    if (opponent.y < bot.y - 40) buttons |= 4;        // JUMP

    // Shoot if opponent is roughly in line of sight
    const dx = opponent.x - bot.x;
    const dy = opponent.y - bot.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 400) buttons |= 8;                     // SHOOT

    this.currentInput = {
      buttons,
      aimX: opponent.x,
      aimY: opponent.y,
    };

    return this.currentInput;
  }
}
```

---

## Open Questions

- [ ] Should the server run on Cloudflare Workers + Durable Objects (as planned in STACK.md) or a traditional Node.js server (Fly.io/Railway) for MVP? Durable Objects have WebSocket support but Colyseus may need adaptation.
- [ ] Exact Colyseus version — should we use Colyseus 0.15.x (stable) or 0.16.x (latest with breaking changes)?
- [ ] Should state sync use Colyseus's built-in binary patch system or manual JSON snapshots via `room.send()`? Binary patches are more efficient but harder to debug.
- [ ] How does the client identify itself across sessions for reconnection? Colyseus uses `sessionId` + `reconnectionToken`, but do we also need to tie this to the wallet address?
- [ ] Bot matches — should they be recorded on-chain or excluded from player stats?
- [ ] Maximum concurrent rooms per server instance? Need load testing to determine when to scale.
- [ ] Should we implement a global lobby room for presence (see who's online) or is that post-MVP?

---

## Notes

- Chickenz uses a custom Bun WebSocket server instead of Colyseus. We chose Colyseus for faster development (built-in rooms, matchmaking, state sync, reconnection). The tradeoff is slightly more overhead per room, but for 1v1 matches this is negligible.
- The 60Hz tick rate matches the client's 60fps target. If performance is an issue, dropping to 30Hz server ticks with 60fps client interpolation is a viable fallback.
- Colyseus's `@colyseus/monitor` provides a web dashboard for inspecting rooms, clients, and state in development. Include it in the dev server setup.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
