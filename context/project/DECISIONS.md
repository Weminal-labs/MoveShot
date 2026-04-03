# Architecture Decision Log

> Log significant decisions here as they are made.
> Never delete entries — add a "superseded by" note instead.

---

## D1: Game Name — MoveShot

**Decision:** Name the game "MoveShot"
**Date:** 2026-04-02
**Context:** Needed a project name for the hackathon submission (project_name in submission.json)
**Options Considered:** InitArena, MoveShot, ChainFrag, Pixel Duels, ArenaVerse
**Rationale:** "MoveShot" references both the Move language (Initia's VM) and "shot" (shooter). Clean, memorable, relevant.
**Consequences:** All branding, README, submission.json, and marketing materials use "MoveShot"

---

## D2: Game Engine — Phaser 3

**Decision:** Use Phaser 3 for the game client rendering
**Date:** 2026-04-02
**Context:** Need a 2D game engine that runs in the browser with pixel art support
**Options Considered:** Phaser 3, PixiJS, raw Canvas API, Kaboom.js
**Rationale:** Chickenz (our reference implementation) uses Phaser 3 and proves it works for this exact game format. Full game framework with physics, sprites, animations built in. Large community and documentation.
**Consequences:** Client depends on Phaser 3 v3.87+. React wraps a Phaser canvas via PhaserGame component.

---

## D3: Game Server — Colyseus.js

**Decision:** Use Colyseus.js for the multiplayer game server
**Date:** 2026-04-02
**Context:** Need real-time multiplayer with WebSocket, rooms, matchmaking, state sync
**Options Considered:** Colyseus.js, custom Bun WebSocket (like Chickenz), Socket.io, Nakama
**Rationale:** Colyseus provides rooms, matchmaking, and state sync out of the box. Chickenz uses custom Bun WS which requires more code. For a 13-day hackathon, Colyseus saves significant time.
**Consequences:** Server uses Node.js (not Bun). Room-based architecture for matches. Colyseus state schema for wire format.

---

## D4: Blockchain — MoveVM Minitia

**Decision:** Deploy a MoveVM Minitia rollup on Initia
**Date:** 2026-04-02
**Context:** Hackathon requires deploying own appchain. Must choose VM: Move, EVM, or Wasm.
**Options Considered:** MoveVM, MiniEVM (Solidity), MiniWasm (Rust)
**Rationale:** Move's resource model makes game assets (weapons, cosmetics) first-class resources that literally cannot be duplicated at the language level. This is the strongest safety guarantee for gaming NFTs. The BlockForge Game blueprint (Initia's own Move example) shows the exact pattern we need.
**Consequences:** Smart contracts written in Move language. Uses InitiaStdlib dependency. Deploy via minitiad CLI.

---

## D5: On-Chain/Off-Chain Split

**Decision:** Real-time gameplay entirely off-chain; ownership and results on-chain
**Date:** 2026-04-02
**Context:** Where to draw the line between blockchain and game server
**Options Considered:** (a) Everything on-chain, (b) Only results on-chain, (c) Results + assets on-chain
**Rationale:** Even 500ms blocks are 30x too slow for 60Hz shooter mechanics. Industry consensus (Shrapnel, Loot Survivor, Parallel) confirms: gameplay off-chain, ownership on-chain. We put match results + NFT assets on-chain, everything else on the game server.
**Consequences:** Game server is authoritative for gameplay. Server-signed attestation bridges to chain. Players never feel blockchain during a match.

---

## D6: Server Attestation over ZK Proofs (Hackathon)

**Decision:** Use server-signed attestation for match results instead of ZK proofs
**Date:** 2026-04-02
**Context:** How to verify match outcomes on-chain. Chickenz uses RISC Zero ZK proofs (~7 min generation time).
**Options Considered:** ZK proofs (RISC Zero), server-signed attestation, optimistic verification
**Rationale:** ZK proofs provide trustless verification but are extremely complex to implement in 13 days. Server attestation (ed25519 signature verified on-chain) is simpler and adequate for hackathon MVP. The server's public key is registered on-chain; contract verifies signature before recording.
**Consequences:** Server is trusted party for match integrity (single point of trust). Post-hackathon, can upgrade to ZK proofs for trustless verification. For judges, server attestation still demonstrates the on-chain recording pattern.

---

## D7: Auto-Signing as Native Feature

**Decision:** Implement auto-signing (Ghost Wallet) as the Initia-native feature
**Date:** 2026-04-02
**Context:** Hackathon requires at least one native feature: auto-signing, interwoven-bridge, or initia-usernames
**Options Considered:** auto-signing, interwoven-bridge, initia-usernames
**Rationale:** For a competitive shooter, wallet popups during gameplay would be fatal to UX. Auto-signing is the only choice that eliminates transaction friction entirely. Uses authz + feegrant to delegate signing to a Ghost Wallet.
**Consequences:** Must set enableAutoSign={true} on InterwovenKitProvider. Frontend needs enable/disable toggle. All in-game txs (match recording, weapon equipping) use auto-sign.

---

## D8: Tournament Staking — Deferred

**Decision:** Defer tournament staking to post-hackathon (v1.1)
**Date:** 2026-04-02
**Context:** Tournament staking (entry fees, bracket progression, auto prize distribution) is a strong feature for judges but complex to build.
**Options Considered:** Build basic version for hackathon, defer entirely
**Rationale:** 13 days is not enough to build reliable tournament staking smart contracts AND the core game. Better to nail the game + basic blockchain integration than spread too thin. Can demonstrate the concept in the demo video as a "coming next" teaser.
**Consequences:** Hackathon MVP focuses on: core gameplay + match recording + weapon/cosmetic NFTs + auto-signing. Tournament staking is T100 in backlog.

---

## D9: Character Theme — Pixel Soldiers + Fantasy Warriors

**Decision:** Character art direction is pixel soldiers combined with fantasy warriors (swords + guns mashup)
**Date:** 2026-04-02
**Context:** Need a character theme for sprites and branding
**Options Considered:** Pixel soldiers, robots/mechs, abstract shapes, fantasy warriors
**Rationale:** User wants a unique mashup — fantasy warriors with swords AND guns. The stomp mechanic is re-flavored as an "aerial sword slash" which fits this theme. Pixel art style similar to Chickenz (24x32px small sprites) keeps art production manageable.
**Consequences:** Character sprites need both sword and gun animations. Art direction blends medieval fantasy with modern weapons. User will source/create art resources.

---

## D10: Hosting — Cloudflare

**Decision:** Host frontend on Cloudflare Pages, game server on Cloudflare Workers/Durable Objects
**Date:** 2026-04-02
**Context:** Need hosting for static frontend and persistent WebSocket game server
**Options Considered:** Cloudflare, Vercel + Fly.io, Railway, VPS
**Rationale:** User preference. Cloudflare Pages for frontend (global CDN, free tier). Durable Objects for game server (persistent WebSocket connections, edge computing). Note: Colyseus.js may need adaptation for Durable Objects — fallback to a simple VPS if this proves too complex for hackathon timeline.
**Consequences:** May need Cloudflare-specific WebSocket patterns. wrangler CLI for deployment.

---

## D11: Stomp Mechanic — Keep as Aerial Sword Slash

**Decision:** Keep the Chickenz stomp/grapple mechanic, re-flavored as an aerial sword slash
**Date:** 2026-04-02
**Context:** Chickenz has a stomp mechanic where landing on an enemy's head latches you on, dealing damage over time until the victim escapes by mashing L/R.
**Options Considered:** Keep as-is, remove entirely, replace with different melee
**Rationale:** The mechanic is already proven in Chickenz's sim code and adds depth to gunplay. Re-flavoring as a sword slash fits the fantasy warrior theme. Code is portable from Chickenz's packages/sim implementation.
**Consequences:** Sim needs stomp detection, grapple state, escape mechanics. Character sprites need aerial slash animation.

---

## D12: Chickenz Comparison — Fixes Applied

**Decision:** Fixed actual errors found during Chickenz code review; kept our own design choices where they were intentional.
**Date:** 2026-04-02
**Context:** Code-level review of github.com/AshFrancis/chickenz revealed some factual errors in our specs but also confirmed many of our deliberate design differences are fine.

**Fixes applied (actual errors):**
1. **Removed sub-steps** — Chickenz uses single step per tick. Our claim of "16 sub-steps borrowed from Chickenz" was false.
2. **Stomp damage:** 8/tick (480 DPS) → **1 per 2 ticks, 50 HP cap, 90-tick escape cooldown** — old value was instant-kill, unplayable.
3. **Added projectile lifetime** — per-weapon tick limits (was missing entirely).
4. **Added weapon respawning** — 300 ticks (5s), type rotation (was missing).
5. **Added `prevInput`** — edge-triggered jump detection (press-to-jump not hold-to-jump).
6. **Added `deathLingerTimer`** — 30 ticks post-kill before matchOver.
7. **Added seeded PRNG** — Mulberry32 for deterministic shotgun spread, stomp auto-run.
8. **Added `lastRemoteInput`** in prediction — use opponent's last known input to reduce divergence.
9. **Added tick-tagged inputs** — input messages include target tick for server queuing.

**Kept our own values (deliberate design choices, not errors):**
- Gravity 0.6, wall slide reduced gravity 0.2, wall jump 6.0/-10.5
- Infinite default Pistol (accessibility), weapon stats, arena 800x600
- Mouse aim (world coordinates), gradual kill wall damage with 100px min gap
- `doubleJumpAvailable` boolean, 3-second countdown

**Consequences:** Feature specs updated with fixes only. Our game feel is intentionally different from Chickenz where we made conscious design choices.

---

<!-- Future decisions logged below -->
