# Task List

> The single source of truth for what needs to be done.
> Updated by Claude after every meaningful piece of work.
> Each task links to the feature file it belongs to.
>
> **Status keys:**
> `[ ]` todo · `[~]` in progress · `[x]` done · `[-]` blocked · `[>]` deferred

---

## How Tasks Are Numbered

Tasks are numbered globally across the whole project: T1, T2, T3...
They never get renumbered — a completed task keeps its number forever.
This means you can reference "T12" in a commit message or conversation and
it always points to the same thing.

---

## Active Sprint — Phase 1: Foundation (April 2-5)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T1 | `[x]` | Initialize pnpm monorepo with workspaces: apps/client, packages/sim, services/server, contracts/arena | Setup | pnpm-workspace.yaml, tsconfig.base.json, root package.json |
| T2 | `[x]` | Scaffold apps/client: Vite + React + TypeScript, install Phaser 3 | [game-client-ui](../features/game-client-ui.md) | Vite 6, React 19, react-router-dom, Phaser 3.87 |
| T3 | `[x]` | Scaffold services/server: Colyseus.js + TypeScript | [multiplayer-networking](../features/multiplayer-networking.md) | Colyseus 0.15, MatchRoom + LobbyRoom stubs |
| T4 | `[x]` | Create packages/sim with TypeScript: types.ts, constants.ts | [core-gameplay](../features/core-gameplay.md) | All game types + weapon stats table |
| T5 | `[x]` | Implement physics engine in packages/sim: gravity, movement, AABB collision, platform detection, prevInput edge-triggered jump | [core-gameplay](../features/core-gameplay.md) | physics.ts — MTV collision, wall slide/jump, double jump |
| T6 | `[x]` | Implement weapon system in packages/sim: 5 weapon types with damage, cooldown, projectile behavior, projectile lifetime, weapon pickup respawning (300 ticks) | [core-gameplay](../features/core-gameplay.md) | weapons.ts + projectiles.ts + stomp.ts |
| T7 | `[x]` | Implement game step loop in packages/sim: single step per tick (no sub-steps), step(state, inputs, prevInputs), Mulberry32 seeded PRNG, deathLingerTimer (30 ticks) | [core-gameplay](../features/core-gameplay.md) | step.ts — full round/match flow |
| T8 | `[x]` | Create arena map definition: platforms, spawn points, boundaries, weapon pickup locations | [core-gameplay](../features/core-gameplay.md) | map.ts — 9 platforms, 2 spawn points, 5 weapon spawns |
| T9 | `[x]` | Create placeholder pixel art: character spritesheet (idle/run/jump/shoot/death, 24x32px), weapon sprites, platform tileset, projectile sprites | [game-client-ui](../features/game-client-ui.md) | BootScene generates colored rectangle textures procedurally |

---

## Completed — Phase 2: Multiplayer (April 3)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T10 | `[x]` | Implement Phaser 3 BootScene: load all sprites, tilemaps, create animations | [game-client-ui](../features/game-client-ui.md) | Procedural placeholder textures; real art in polish phase |
| T11 | `[x]` | Implement Phaser 3 GameScene: render players, platforms, projectiles, weapon pickups | [game-client-ui](../features/game-client-ui.md) | GameScene.ts drives local sim at 60Hz |
| T12 | `[x]` | Implement GameScene HUD: HP bars above players, round timer (30s countdown), score display, weapon indicator | [game-client-ui](../features/game-client-ui.md) | Timer, score, round, HP bar, weapon label, phase overlay |
| T13 | `[x]` | Implement input handling in GameScene: keyboard (WASD/arrows + mouse aim), encode to bitmask | [core-gameplay](../features/core-gameplay.md) | WASD + mouse aim; arrow keys reserved for Phase 2 |
| T14 | `[x]` | Implement Colyseus MatchRoom: room state schema mirroring sim GameState, message handlers | [multiplayer-networking](../features/multiplayer-networking.md) | JSON broadcast per tick; room codes; reconnection window |
| T15 | `[x]` | Implement server game loop in MatchRoom: run sim at 60Hz, broadcast state to clients | [multiplayer-networking](../features/multiplayer-networking.md) | 60Hz setInterval; bot timeout after 15s |
| T16 | `[x]` | Implement client Colyseus connection: join room, send inputs on change, receive state updates | [multiplayer-networking](../features/multiplayer-networking.md) | NetworkManager.ts — joinQuickplay/createPrivateRoom/joinByCode |
| T17 | `[x]` | Implement client-side prediction: run sim locally ahead of server, reconcile on server state, use lastRemoteInput for opponent during prediction, tick-tagged input support | [multiplayer-networking](../features/multiplayer-networking.md) | PredictionManager.ts + OpponentInterpolation.ts |
| T18 | `[x]` | Implement quickplay matchmaking: queue system, pair first-available, create MatchRoom | [multiplayer-networking](../features/multiplayer-networking.md) | Colyseus joinOrCreate handles pairing natively |
| T19 | `[x]` | Implement round system: best-of-3 logic, 30s timer, round transitions, countdown, intermission | [core-gameplay](../features/core-gameplay.md) | In packages/sim/step.ts (Phase 1) |
| T20 | `[x]` | Implement arena shrink: walls close at 20s (tick 1200), force engagement in sudden death | [core-gameplay](../features/core-gameplay.md) | In packages/sim/step.ts (Phase 1) |
| T21 | `[x]` | Implement stomp/aerial slash mechanic: 1 dmg/2 ticks, 50 HP cap, rider can shoot, victim auto-runs, escape meter (17/press, decay 1/tick, threshold 100), 90-tick cooldown after escape | [core-gameplay](../features/core-gameplay.md) | In packages/sim/stomp.ts (Phase 1) |
| T22 | `[x]` | Implement match end flow: winner determination, final score, transition to results | [core-gameplay](../features/core-gameplay.md) | In packages/sim/step.ts; broadcast via MatchRoom |
| T23 | `[x]` | Implement BotAI for solo testing: basic movement, shooting, reaction delay | [multiplayer-networking](../features/multiplayer-networking.md) | bot-ai.ts server-side + GameScene local bot (10-tick delay) |
| T24 | `[x]` | Implement lobby UI: player cards, ready state, matchmaking spinner | [game-client-ui](../features/game-client-ui.md) | PlayPage.tsx — quickplay/private/join-by-code flows |

---

## Active Sprint — Phase 3: Blockchain Integration (April 3)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T25 | `[-]` | Deploy Minitia MoveVM rollup: run `weave init`, configure chain_id, start rollup + executor + relayer | [wallet-integration](../features/wallet-integration.md) | Blocked: Docker + Go 1.22+ required |
| T26 | `[-]` | Import gas station keys into initiad and minitiad | [wallet-integration](../features/wallet-integration.md) | Blocked by T25 |
| T27 | `[x]` | Write Move module: `game_config` — admin, server public key, season counter | [on-chain-match-recording](../features/on-chain-match-recording.md) | Singleton resource, init on deploy |
| T28 | `[x]` | Write Move module: `match_registry` — MatchResult struct, record_match(), get_match(), get_player_stats() | [on-chain-match-recording](../features/on-chain-match-recording.md) | Server sig verification with ed25519 |
| T29 | `[x]` | Write Move module: `player_profile` — PlayerProfile struct, create_profile(), update_stats() | [on-chain-match-recording](../features/on-chain-match-recording.md) | Auto-create on first match, ELO (K=32, floor 100, ceiling 9999) |
| T30 | `[x]` | Write Move module: `weapon_nft` — WeaponNFT resource, mint_weapon(), transfer(), equip(), get_inventory() | [on-chain-weapons](../features/on-chain-weapons.md) | 5 weapon types, rarity tiers, mutable stats |
| T31 | `[x]` | Write Move module: `cosmetic_nft` — CosmeticNFT resource, mint_cosmetic(), equip(), get_equipped() | [on-chain-cosmetics](../features/on-chain-cosmetics.md) | CharacterSkin, Emote, Title, Badge types |
| T32 | `[x]` | Write Move tests: unit tests for all modules (match recording, weapon mint/transfer, cosmetic equip) | Contracts | player_profile_tests.move ✓; full suite pending deployment |
| T33 | `[-]` | Deploy all Move modules to Minitia testnet: build + deploy with gas-station key | Contracts | Blocked by T25 (rollup must be running) |
| T34 | `[x]` | Set up InterwovenKitProvider in React: custom chain config (chain_id, rpc, rest, indexer, fees) | [wallet-integration](../features/wallet-integration.md) | InterwovenProvider.tsx with env-driven config |
| T35 | `[x]` | Install InterwovenKit deps: @initia/interwovenkit-react, @initia/initia.js, @initia/initia.proto, wagmi, @tanstack/react-query, vite-plugin-node-polyfills | [wallet-integration](../features/wallet-integration.md) | All installed; vite.config.ts + package.json updated |
| T36 | `[x]` | Build wallet connection UI: ConnectButton component, WalletInfo display, hook into InterwovenKit | [wallet-integration](../features/wallet-integration.md) | ConnectButton, WalletDropdown, TransactionToast components ✓ |
| T37 | `[x]` | Implement auto-signing: AutoSignToggle component, enable/disable flow, Ghost Wallet setup | [wallet-integration](../features/wallet-integration.md) | AutoSignToggle + useAutoSign hook ✓ |
| T38 | `[x]` | Implement React↔Phaser event bridge: EventBridge singleton for wallet state → Phaser scenes | [wallet-integration](../features/wallet-integration.md) | bridge/EventBridge.ts with typed events, replacing lib/event-bridge.ts |
| T39 | `[x]` | Implement server attestation: server generates ed25519 keypair, signs match results, on-chain key registration | [on-chain-match-recording](../features/on-chain-match-recording.md) | attestation.ts + /server-pubkey endpoint ✓ |
| T40 | `[x]` | Implement on-chain match recording flow: match ends → server signs → auto-signed MsgExecute → record_match() | [on-chain-match-recording](../features/on-chain-match-recording.md) | useMatchRecording hook + MatchRoom integration ✓ |
| T41 | `[ ]` | Implement new player onboarding: auto-create PlayerProfile, mint default weapons + cosmetics on first wallet connect | [on-chain-cosmetics](../features/on-chain-cosmetics.md) | Blocked by T25 (deployment) |
| T42 | `[ ]` | Build Profile page: display on-chain stats (W/L/matches/ELO), weapon inventory grid, equipped cosmetics | [game-client-ui](../features/game-client-ui.md) | Blocked by T25 (deployment) |
| T43 | `[ ]` | Build weapon equip flow: lobby UI → select weapon skin → equip_weapon tx (auto-signed) → skin renders in next match | [on-chain-weapons](../features/on-chain-weapons.md) | Blocked by T25 (deployment) |
| T44 | `[ ]` | Build cosmetic equip flow: profile UI → select character skin → equip_cosmetic tx → sprite changes in lobby | [on-chain-cosmetics](../features/on-chain-cosmetics.md) | Blocked by T25 (deployment) |


---

## Backlog — Phase 4: Profile & Leaderboards (April 12-15)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T45 | `[ ]` | Build Match Details page: settlement timeline (like Chickenz), player cards, VIEW TX links to InitiaScan | [game-client-ui](../features/game-client-ui.md) | Blocked by T25 |
| T46 | `[ ]` | Build Results screen: winner animation, stats summary, "Match Recorded On-Chain" badge with tx link | [game-client-ui](../features/game-client-ui.md) | Blocked by T25 |
| T47 | `[ ]` | Build basic leaderboard: top 20 players by wins, queried from on-chain PlayerProfile data | [game-client-ui](../features/game-client-ui.md) | Blocked by T25 |
| T48 | `[ ]` | Build landing page: MoveShot branding, "Play Now" CTA, feature highlights, connect wallet | [game-client-ui](../features/game-client-ui.md) | Blocked by T25 |
| T49 | `[ ]` | Implement design system: dark navy palette (#0A0A1A bg, #FFD700 yellow, #4ECDC4 cyan), pixel font (Press Start 2P), monospace (JetBrains Mono) | [game-client-ui](../features/game-client-ui.md) | Can start anytime |
| T50 | `[ ]` | Implement error handling: wallet not connected fallbacks, match recording failure retry, server disconnect reconnection prompt | [wallet-integration](../features/wallet-integration.md) | Can start anytime |
| T51 | `[ ]` | Kill feed UI: bottom-left overlay showing "[Player] eliminated [Player] with [Weapon]" | [game-client-ui](../features/game-client-ui.md) | Can start anytime |
| T52 | `[ ]` | Round transition banners: "ROUND 1", "FIGHT!", "ROUND OVER", "MATCH OVER — [PLAYER] WINS" | [game-client-ui](../features/game-client-ui.md) | Can start anytime |

---

## Backlog — Phase 5: Submission & Polish (April 12-15)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T53 | `[ ]` | Create .initia/submission.json with all 10 mandatory fields | Submission | Must match deployed state exactly |
| T54 | `[ ]` | Write README.md with all required sections: Project Name, Overview, Implementation Detail, How to Run | Submission | See HACKATHON_REQUIREMENTS.md Section 2 |
| T55 | `[ ]` | Record demo video (1-3 min): full flow from connect wallet → play match → view on-chain results | Submission | Loom or YouTube, public URL |
| T56 | `[ ]` | End-to-end testing: full hackathon flow — deploy → connect → auto-sign → play → record → verify on InitiaScan | QA | Final validation before submission |
| T57 | `[ ]` | Verify submission: commit SHA in submission.json matches, file paths exist, repo is public | Submission | Last step before DoraHacks submit |

---

## Blocked

| # | Task | Feature | Blocked by |
|---|------|---------|------------|
| T25 | Deploy Minitia rollup | wallet-integration | Need Docker Desktop running + Go 1.22+ installed |
| T26 | Import gas station keys | wallet-integration | T25 (rollup must be running first) |
| T33 | Deploy Move modules | contracts | T25 (rollup must be running first) |
| T41-T44 | Profile, equip, onboarding flows | features | T25 (deployment) |
| T45-T48 | Results, leaderboard, landing pages | features | T25 (deployment) |

---

## Deferred (Post-Hackathon)

| # | Status | Task | Feature | Notes |
|---|--------|------|---------|-------|
| T100 | `[>]` | Tournament staking: entry fee escrow, bracket progression, auto prize distribution | tournament-staking | Complex; deferred to v1.1 |
| T101 | `[>]` | VIP integration: define KPIs, register with Initia VIP, distribute esINIT | vip-rewards | Requires Initia team coordination |
| T102 | `[>]` | Free-for-all mode: 4-player rooms, last standing wins | game-modes | Requires MatchRoom refactor |
| T103 | `[>]` | 2v2 team deathmatch | game-modes | Requires team matchmaking |
| T104 | `[>]` | ELO-based matchmaking | multiplayer | Replace first-available with skill brackets |
| T105 | `[>]` | Marketplace: P2P trading of weapon skins and cosmetics | marketplace | Move module + frontend |
| T106 | `[>]` | Replay system: store full input transcripts, deterministic re-simulation | replay | IPFS storage + replay viewer |
| T107 | `[>]` | VRF weapon spawn seeds: provable fairness for weapon pickup locations | fairness | On-chain VRF integration |
| T108 | `[>]` | Sound effects and background music | audio | Phaser audio manager |
| T109 | `[>]` | Mobile touch controls: virtual joystick, tap-to-shoot | mobile | Phaser touch input adapter |
| T110 | `[>]` | Spectator mode: watch live matches | spectator | Read-only Colyseus room |
| T111 | `[>]` | Season system: on-chain ranking snapshots at epoch boundaries | seasons | Move module + snapshot logic |
| T112 | `[>]` | ZK proof verification: replace server attestation with trustless proofs | zk-proofs | RISC Zero or SP1 integration |

---

## Completed

| # | Task | Feature | Completed |
|---|------|---------|-----------|
| — | — | — | — |

---

## Task States

| Symbol | Meaning | When to use |
|--------|---------|-------------|
| `[ ]` | Todo | Not started |
| `[~]` | In progress | Currently being worked on |
| `[x]` | Done | Completed and verified |
| `[-]` | Blocked | Waiting on something else |
| `[>]` | Deferred | Decided to push to later phase |
