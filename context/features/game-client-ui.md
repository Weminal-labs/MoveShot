# Feature: Game Client UI

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

The React + Phaser 3 frontend application that players interact with. This is everything the player sees, hears, and clicks. The architecture is a React shell (routing, providers, wallet UI, lobby, results pages) wrapping a Phaser 3 canvas (the actual game rendering). React handles all non-game UI (menus, wallet, lobby, results), while Phaser handles all in-game rendering (players, platforms, projectiles, weapons, HUD, effects). The two communicate via a shared EventBridge. The design language is dark navy backgrounds, yellow accents, cyan links, pixel/monospace typography, and a gritty competitive aesthetic that says "fast-paced shooter" not "corporate blockchain app."

---

## Users

- **Players** — interact with every element of this feature. They navigate menus, connect wallets, queue for matches, play the game, and review results. The UI must be fast, clear, and never block them from getting into a match.
- **Spectators (post-MVP)** — would view the Phaser canvas in a read-only mode. Not in scope for v1 but the architecture should not prevent it.
- **Developers** — build and maintain the React components and Phaser scenes. Need clear separation of concerns, reusable components, and a consistent styling approach.

---

## User Stories

- As a **player**, I want to see a home page that immediately communicates what MoveShot is and has a big "PLAY" button so that I can start a match within seconds.
- As a **player**, I want to see a lobby with my opponent's name and a ready button so that I know when the match is about to start.
- As a **player**, I want smooth 60fps gameplay rendering with clear character animations, projectile trails, and hit feedback so that combat feels impactful.
- As a **player**, I want an in-game HUD showing HP bars, round timer, score, and my current weapon so that I always know the match state.
- As a **player**, I want a results screen after each match showing the winner, stats, and an on-chain confirmation so that the match feels official.
- As a **player**, I want a profile page showing my wallet address, win/loss record, and equipped cosmetics so that I have a sense of progression.
- As a **player**, I want a match details page (like Chickenz) showing settlement timeline and VIEW TX links so that I can verify the match on-chain.
- As a **player**, I want the game to run smoothly on my desktop without performance issues so that gameplay is competitive.
- As a **developer**, I want Phaser scenes to be cleanly separated from React components with a clear communication pattern so that the codebase is maintainable.

---

## Behaviour

### Happy Path

#### App Boot Sequence
1. Player navigates to `https://moveshot.gg` (or localhost in dev).
2. Vite serves the React SPA. `main.tsx` renders:
   ```
   InterwovenProvider → QueryClientProvider → WagmiProvider → BrowserRouter → App
   ```
3. `App.tsx` renders the global layout: nav bar (logo, Connect Wallet button, navigation links) + `<Outlet>` for page content.
4. Home page renders with: game logo, tagline ("Competitive 2D Shooter on Initia"), PLAY button, brief feature highlights, and footer with hackathon attribution.

#### Navigation Structure
```
/                → Home/Landing page
/play            → Matchmaking page (quickplay + room codes)
/game/:roomId    → Active game (Phaser canvas)
/results/:matchId → Post-match results
/profile         → Player profile (wallet-gated)
/match/:matchId  → Match details (settlement timeline, VIEW TX)
```

#### Home / Landing Page
1. Full-viewport hero section with animated pixel art background (parallax scrolling arena scene or static stylized arena).
2. Game logo "MOVESHOT" in large pixel font, centered.
3. Tagline: "Competitive 2D Shooter on Initia" in monospace.
4. Primary CTA: "PLAY NOW" button (yellow `#FFD700`, large, pulsing glow animation). Links to `/play`.
5. Secondary CTA: "Connect Wallet" button in the nav bar.
6. Feature cards below the fold (3 cards):
   - "Fast Matches" — Best-of-3, 30-second rounds
   - "True Ownership" — Weapons and skins as Move resources
   - "Zero Popups" — Auto-signing for invisible blockchain
7. Footer: "Built for INITIATE Season 1 | MoveShot on Initia" + GitHub link.

#### Matchmaking Page (/play)
1. Page displays two options side by side:
   - **Quick Play** — large button. Click to join the quickplay queue.
   - **Private Match** — input field for room code + "JOIN" button. Below: "CREATE ROOM" button.
2. Player clicks "Quick Play":
   a. Button changes to a spinning loader with text: "Finding opponent..."
   b. Client calls `colyseusManager.joinQuickplay(username, walletAddress)`.
   c. On match found, client navigates to `/game/:roomId`.
   d. If no opponent after 15 seconds, prompt: "No opponents found. Play against a bot?" with Accept/Cancel buttons.
3. Player clicks "CREATE ROOM":
   a. Client creates a private room. Receives a 6-character room code.
   b. UI displays: "Room Code: **ABC123**" with a COPY button.
   c. Text: "Share this code with your opponent. Waiting for them to join..."
   d. When opponent joins, navigate to `/game/:roomId`.
4. Player enters a room code and clicks "JOIN":
   a. Client joins the room by code.
   b. If room exists and has space, navigate to `/game/:roomId`.
   c. If room not found, show error: "Room not found. Check the code and try again."

#### Lobby Phase (inside /game/:roomId, before match starts)
1. Phaser is not yet active. React renders the lobby UI within the game page.
2. Lobby shows two **player cards** side by side:
   - Player name (or "Waiting..." for empty slot)
   - Equipped character skin preview (static sprite from the spritesheet)
   - Wallet address (truncated, if connected)
   - "READY" indicator (green checkmark when ready)
3. Below the cards: a "READY" button. Both players must click READY.
4. When both players are ready, a 3-second countdown ("3... 2... 1... FIGHT!") displays in large centered text.
5. At countdown end, React hides the lobby overlay and Phaser's `GameScene` activates.

#### Game Scene (Phaser — GameScene.ts)
1. **Camera setup:** Phaser camera fills the game container div. Viewport matches the arena dimensions (e.g., 800x600). No scrolling for MVP (single-screen arena).
2. **Map rendering:** Platform tileset drawn from tilemap data. Platforms are visually distinct from the background. Background layers create depth (parallax optional).
3. **Player rendering:**
   - Each player is a `Phaser.GameObjects.Sprite` using the character spritesheet.
   - Animation states: `idle` (4 frames), `run` (6 frames), `jump` (2 frames — ascend/descend), `wall_slide` (2 frames), `shoot` (3 frames), `death` (4 frames).
   - Sprite is 24x32px, rendered at 2x or 3x scale (48x64 or 72x96 display pixels) for visibility.
   - Player faces the direction of movement (`flipX` on the sprite).
4. **Weapon rendering:**
   - Current weapon is drawn as a small sprite attached to the player, rotating to match aim direction.
   - Weapon pickups float on the map with a bobbing animation (sine wave Y offset) and a subtle glow.
5. **Projectile rendering:**
   - Each projectile is a small sprite or rectangle matching the weapon type:
     - Pistol: small yellow dot (4x4px)
     - Shotgun: 6 smaller yellow dots in a cone
     - Sniper: long thin cyan line (2x12px)
     - Rocket: larger red-orange sprite (8x8px) with a particle trail
     - SMG: small yellow dot (3x3px)
   - Projectiles are destroyed with a small flash/particle effect on impact.
6. **HUD rendering (Phaser overlay):**
   - **HP bars:** Positioned above each player's head. Green when >50%, yellow 25-50%, red <25%. Width proportional to HP (e.g., 30px at 100HP). Background bar in dark grey.
   - **Player names:** Text above HP bar. White monospace font, small (8px pixel font).
   - **Round timer:** Large centered text at top of screen. Counts down from 0:30. Turns red at 0:10. Flashes at 0:05.
   - **Score display:** Top-left corner. "P1: [rounds] — P2: [rounds]". Highlights the leading player.
   - **Current weapon indicator:** Bottom-left corner for local player. Shows weapon icon + name. Highlights ammo/cooldown status.
   - **Round banner:** "ROUND 1" / "ROUND 2" / "ROUND 3" displayed briefly at round start, large centered text with dramatic entry animation.
   - **Kill feed:** Top-right corner. Shows recent kills: "Player1 [weapon icon] Player2". Fades after 3 seconds.
7. **Arena shrink visual:**
   - At 20 seconds, the edges of the arena darken with a red tint.
   - Red translucent rectangles advance inward matching the kill wall positions.
   - Pulsing danger indicator at the edges.
8. **Effects:**
   - Screen shake on taking damage (intensity proportional to damage: 2px for pistol, 5px for rocket).
   - Muzzle flash on weapon fire (small white sprite for 2 frames).
   - Hit markers when landing a shot (small red X that fades).
   - Death animation: character flashes white, plays death sprite animation, fades out.

#### Phaser Integration in React (PhaserGame.tsx)

```typescript
import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene';
import { GameScene } from '../scenes/GameScene';

interface Props {
  roomId: string;
  onGameReady?: () => void;
}

export function PhaserGame({ roomId, onGameReady }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,           // WebGL with Canvas fallback
      parent: containerRef.current,
      width: 800,
      height: 600,
      pixelArt: true,              // Nearest-neighbor scaling for crisp pixels
      backgroundColor: '#0A0A1A',
      physics: {
        default: 'arcade',         // Not used for game physics (sim handles it)
        arcade: { gravity: { x: 0, y: 0 }, debug: false },
      },
      scene: [BootScene, GameScene],
      scale: {
        mode: Phaser.Scale.FIT,    // Fit canvas to container maintaining aspect ratio
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: false,          // Crisp pixel art
        pixelArt: true,
        roundPixels: true,
      },
    };

    gameRef.current = new Phaser.Game(config);

    // Pass room ID to scenes via registry
    gameRef.current.registry.set('roomId', roomId);

    if (onGameReady) {
      gameRef.current.events.once('ready', onGameReady);
    }

    return () => {
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, [roomId]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        maxWidth: '800px',
        aspectRatio: '4/3',
        margin: '0 auto',
        border: '2px solid #333',
        borderRadius: '4px',
      }}
    />
  );
}
```

#### Results Page (/results/:matchId)
1. After match ends, the `GameScene` emits `match:ended` via EventBridge with match results.
2. React navigates to `/results/:matchId`.
3. Results page displays:
   - **Winner banner:** "VICTORY" (if local player won) or "DEFEAT" in large text. Winner's character sprite animated (idle loop).
   - **Score:** "2 — 1" or "2 — 0" in large text.
   - **Stats cards** for each player:
     - Damage dealt
     - Weapons used (icons)
     - Rounds won
     - Kills per round
   - **On-chain status:** "Match Recorded On-Chain" with a green checkmark and a "VIEW TX" link to InitiaScan. If the transaction is still pending, show a spinner with "Recording match..."
   - **Action buttons:** "PLAY AGAIN" (returns to `/play`), "VIEW MATCH DETAILS" (goes to `/match/:matchId`).

#### Match Details Page (/match/:matchId)
1. Designed to match the Chickenz screenshot style — shows the full settlement and verification of the match.
2. **Header:** "Match #[matchId]" with date/time.
3. **Player cards:** Two cards showing each player:
   - Character sprite
   - Player name
   - Wallet address (truncated, clickable to InitiaScan)
   - "VERIFIED" badge (green) if wallet was connected during match
   - Final score
4. **Settlement timeline:** Vertical timeline showing:
   - "Match Started" — timestamp
   - "Round 1 — [Winner]" — timestamp
   - "Round 2 — [Winner]" — timestamp
   - "Round 3 — [Winner]" (if played) — timestamp
   - "Match Settled On-Chain" — timestamp + TX hash
5. **Transaction links:** For each on-chain action, a "VIEW TX" button linking to `https://scan.testnet.initia.xyz/tx/{txHash}`.
6. **Action buttons:** "REPLAY" (stretch goal — replays the match from sim data), "DOWNLOAD REPLAY" (stretch goal), "BACK TO LOBBY".

#### Profile Page (/profile)
1. **Wallet-gated:** If not connected, show "Connect your wallet to view your profile" with a Connect button.
2. **Player info:**
   - Character sprite (equipped skin, animated idle)
   - Player name (from Colyseus sessions; editable)
   - Wallet address (full, with copy button)
3. **Stats section:**
   - Matches played
   - Wins / Losses
   - Win rate (percentage)
   - Favourite weapon (most kills with)
   - Current streak
4. **Cosmetics section (stretch goal):**
   - Grid of owned character skins (from on-chain NFTs)
   - Equipped skin highlighted
   - Click to equip
5. **Match history:**
   - List of recent matches (last 10)
   - Each entry: opponent name, result (W/L), score, date, "VIEW" link to match details

### Edge Cases & Rules

- **Phaser fails to initialize (WebGL not supported):** Phaser falls back to Canvas renderer automatically (`type: Phaser.AUTO`). If even Canvas fails (extremely old browser), show an error: "Your browser doesn't support this game. Please use Chrome, Firefox, or Edge."
- **Asset loading fails:** `BootScene` has an error handler. If critical assets fail to load (spritesheet, tilemap), show "Failed to load game assets. Please refresh." Do NOT proceed to GameScene with missing assets.
- **Window loses focus during match:** Game continues — the sim runs on the server regardless. The client may fall behind on rendering but reconciles when focus returns. Phaser's `game.events.on('blur', ...)` pauses rendering but not networking.
- **Window resize:** Phaser's `Scale.FIT` mode handles this. The canvas resizes proportionally within its container. React layout is responsive with CSS.
- **Very slow connection (>200ms):** Client prediction handles this. The local player feels responsive. The opponent may appear slightly behind. If the connection is so slow that state updates stop arriving for >2 seconds, show a "Connection lost..." overlay.
- **Player navigates away during match:** Browser `beforeunload` event shows a confirmation dialog: "You're in an active match. Leaving will count as a forfeit." If they leave, the Colyseus `onLeave` handler fires.
- **Mobile/touch device:** Not in MVP scope. Show a message: "MoveShot is designed for desktop. Mobile support coming soon." Minimum viewport: 1024x768.
- **Ad blockers / extension conflicts:** Some browser extensions interfere with WebSocket connections or Phaser's canvas. No specific mitigation for MVP, but error messages should be clear enough for players to troubleshoot.
- **Multiple matches in one session:** When navigating from results back to `/play` and into a new match, the previous Phaser game instance MUST be fully destroyed before creating a new one. `gameRef.current.destroy(true)` in the cleanup effect handles this.

---

## Connections

- **Depends on:** `core-gameplay` (Phaser renders the `GameState` from the sim), `multiplayer-networking` (Colyseus provides state updates and handles matchmaking), `wallet-integration` (wallet UI components, transaction sending for match recording).
- **Triggers:** `wallet-integration` (match:ended event triggers on-chain recording).
- **Shares data with:** All other features via the EventBridge. `@arena/sim/types.ts` for `GameState` rendering. Colyseus room state for lobby and match rendering.

---

## MVP vs Full Version

| Aspect                    | MVP (v1)                                                       | Full Version                                                        |
|---------------------------|----------------------------------------------------------------|---------------------------------------------------------------------|
| Pages                     | Home, Play, Game, Results, Profile                             | + Leaderboard, Marketplace, Tournament Bracket, Settings            |
| Phaser scenes             | BootScene, GameScene                                           | + MenuScene, ResultsScene (in-engine), TutorialScene                |
| HUD elements              | HP bar, timer, score, weapon indicator                         | + Floating damage numbers, combo counter, minimap                   |
| Character animations      | idle, run, jump, wall_slide, shoot, death (6 states)           | + crouch, dash, melee_attack, emote, victory_pose                   |
| Visual effects            | Screen shake, muzzle flash, hit markers                        | + Particle systems, weather, dynamic lighting, explosion debris     |
| Audio                     | None (out of scope per SCOPE.md)                               | Full sound effects + music (weapon sounds, impact, ambient)         |
| Map count                 | 1 arena                                                        | 5+ themed arenas with unique tilesets                               |
| Responsive                | Desktop only (min 1024x768)                                    | + Tablet landscape, mobile portrait (touch controls)                |
| Profile                   | Basic stats from on-chain data                                 | + Cosmetic inventory, loadout builder, achievement badges           |
| Match details             | Settlement timeline, VIEW TX link                              | + Full replay viewer, round-by-round breakdown, heatmaps           |
| Accessibility             | Basic keyboard controls                                        | + Key rebinding, colour-blind mode, screen reader for menus        |
| Performance               | Unoptimized (but targeting 60fps)                              | + Asset compression, texture atlases, object pooling               |

---

## Security Considerations

- **No sensitive data in the frontend:** Wallet private keys never touch our code (handled by InterwovenKit). No API keys in the client bundle (Vite env vars prefixed with `VITE_` are public by design — only put public values there).
- **User-generated content sanitization:** Player names are sanitized before rendering. No HTML injection — names are rendered as text nodes only (React's default JSX escaping handles this, but verify in Phaser text objects too).
- **Player name validation:** Max 16 characters, alphanumeric + underscore only. Enforced on the server (Colyseus `onAuth`), displayed as-is on the client. Reject names containing profanity (basic blocklist on server).
- **No cheating via client modification:** The client renders state received from the server. A modified client could render fake health bars or hide the opponent, but cannot affect the authoritative game state. This is acceptable for MVP.
- **XSS prevention in transaction links:** InitiaScan URLs are constructed from validated tx hashes (hex strings only). Never interpolate arbitrary user input into URLs.
- **Content Security Policy:** Set appropriate CSP headers in Cloudflare Pages: allow `wss://` for Colyseus WebSocket, `https://` for RPC/REST, and `blob:`/`data:` for Phaser assets.
- **No localStorage for sensitive data:** Only store preferences (sound settings, last username). Wallet state is managed by InterwovenKit.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T80    | `[ ]`  | Set up `apps/client/` with Vite + React + TypeScript. Configure `vite.config.ts` with React plugin, nodePolyfills, path aliases. Set up `tsconfig.json` with strict mode. Install Phaser 3 as a dependency. |
| T81    | `[ ]`  | Create the React app shell: `main.tsx` (providers), `App.tsx` (layout + React Router), global CSS with design system variables (`--bg-primary: #0A0A1A`, `--accent-yellow: #FFD700`, `--accent-cyan: #4ECDC4`, `--text-primary: #FFFFFF`, `--text-secondary: #888888`). Pixel font import (e.g., Press Start 2P from Google Fonts + monospace fallback). |
| T82    | `[ ]`  | Build the Home/Landing page: hero section with logo, tagline, animated background (CSS or static image), "PLAY NOW" button linking to `/play`, feature cards, footer. Mobile-responsive (stacks vertically on small screens but shows desktop-recommended message). |
| T83    | `[ ]`  | Build the Play/Matchmaking page: Quick Play button with loading state, Private Match section (Create Room + Join by Code input), connection error handling, bot match offer UI. Integrate with `ColyseusClient.ts` for actual room joining. |
| T84    | `[ ]`  | Build the Game page shell: React wrapper at `/game/:roomId` containing the Lobby overlay (pre-match) and the PhaserGame component (during match). Handle transitions: lobby → countdown → Phaser active → match end → navigate to results. |
| T85    | `[ ]`  | Build the PhaserGame React component: Phaser.Game initialization with correct config (pixelArt, scale FIT, 800x600), cleanup on unmount, roomId passed via registry. Verify Phaser boots and displays a colored background. |
| T86    | `[ ]`  | Implement `BootScene.ts`: preload all game assets — character spritesheet (with frame definitions for each animation state), weapon sprites (5 weapons), projectile sprites, platform tileset, weapon pickup sprites, HUD icons, pixel font bitmap. Show a loading bar during preload. Transition to GameScene on complete. |
| T87    | `[ ]`  | Implement `GameScene.ts` — map and platform rendering: read map data from `@arena/sim`, draw platforms using the tileset, draw background layers. Static for now (no players/projectiles yet). Verify platforms are positioned correctly per sim coordinates. |
| T88    | `[ ]`  | Implement `GameScene.ts` — player rendering: create player sprites from the spritesheet, define animations (idle 4 frames, run 6 frames, jump 2 frames, wall_slide 2 frames, shoot 3 frames, death 4 frames). Update sprite position and animation state from `GameState` every frame. Flip sprite based on facing direction. |
| T89    | `[ ]`  | Implement `GameScene.ts` — projectile rendering: create projectile sprites/graphics matching each weapon type (sized per spec). Update positions from `GameState`. Destroy sprites when projectiles die. Add impact flash effect (2-frame white sprite). |
| T90    | `[ ]`  | Implement `GameScene.ts` — weapon pickup rendering: floating weapon sprites at pickup positions with sine-wave bobbing animation and glow effect (tint pulse). Remove sprite when picked up. |
| T91    | `[ ]`  | Implement `GameScene.ts` — HUD layer: HP bars above players (coloured green/yellow/red), player name text, round timer (top-centre, counts down, turns red at 10s), score display (top-left), current weapon indicator (bottom-left for local player), round banner ("ROUND 1" etc. with fade-in/out), kill feed (top-right, fades after 3s). All HUD elements use Phaser's `setScrollFactor(0)` so they don't move with the camera. |
| T92    | `[ ]`  | Implement `GameScene.ts` — visual effects: screen shake on damage (camera shake, intensity = damage / 20), muzzle flash sprite on fire, hit marker sprite on landed shot, arena shrink red overlay (two Phaser rectangles advancing inward with alpha pulse). |
| T93    | `[ ]`  | Build the Results page: winner/defeat banner, score display, per-player stat cards, on-chain recording status (pending spinner → confirmed with VIEW TX link), PLAY AGAIN and VIEW DETAILS buttons. Pull match data from Colyseus `match_end` message stored in React state. |
| T94    | `[ ]`  | Build the Match Details page: match header, player cards with VERIFIED badges, settlement timeline (vertical timeline with round results and on-chain settlement), VIEW TX links to InitiaScan. Data from on-chain query or cached match results. |
| T95    | `[ ]`  | Build the Profile page: wallet-gated (show connect prompt if not connected), player info section (character sprite, name, address), stats section (matches/wins/losses/rate/streak), match history list (recent 10 matches with opponent, result, score, VIEW link). Data from on-chain queries via `@initia/initia.js`. |

---

## Implementation Guide

### File Structure

```
apps/client/
  public/
    assets/
      sprites/
        soldier-spritesheet.png    # 24x32px frames, all animation states
        weapons.png                # Weapon sprites (pickup + held versions)
        projectiles.png            # Projectile sprites per weapon type
      tiles/
        arena-tileset.png          # Platform tileset (16x16 or 32x32 tiles)
        arena-map.json             # Tiled JSON export (or hand-coded tilemap data)
      ui/
        hud-icons.png              # Weapon icons for HUD
        logo.png                   # MoveShot logo
      fonts/
        pixel-font.png             # Bitmap font for Phaser text
        pixel-font.xml             # Bitmap font descriptor
  src/
    main.tsx                       # Entry point: providers + BrowserRouter
    App.tsx                        # Layout: nav bar + <Outlet>
    index.css                      # Global styles, CSS variables, font imports
    config/
      chain.ts                     # Minitia chain config (from wallet-integration)
      contracts.ts                 # Contract addresses
      game.ts                      # Game-specific config (arena size, scale factor)
    providers/
      InterwovenProvider.tsx        # Wallet providers (from wallet-integration)
    hooks/
      useWallet.ts                 # (from wallet-integration)
      useAutoSign.ts               # (from wallet-integration)
      useTransaction.ts            # (from wallet-integration)
      useMatchResult.ts            # Stores match result from Colyseus for results page
      useOnChainProfile.ts         # Fetches player stats from chain
    components/
      layout/
        NavBar.tsx                 # Logo + nav links + ConnectButton
        Footer.tsx                 # Attribution footer
      wallet/
        ConnectButton.tsx          # (from wallet-integration)
        AutoSignToggle.tsx
        WalletDropdown.tsx
        TransactionToast.tsx
      lobby/
        PlayerCard.tsx             # Player name, skin preview, ready state
        ReadyButton.tsx            # Ready toggle
        Countdown.tsx              # 3-2-1-FIGHT countdown overlay
      game/
        PhaserGame.tsx             # Phaser.Game wrapper component
        LobbyOverlay.tsx           # Pre-match lobby rendered over game container
        ConnectionStatus.tsx       # "Connecting..." / "Connection lost" overlay
      results/
        WinnerBanner.tsx           # VICTORY / DEFEAT display
        StatCard.tsx               # Per-player stats card
        OnChainStatus.tsx          # Recording status + VIEW TX link
      match/
        SettlementTimeline.tsx     # Vertical timeline of match events
        PlayerVerification.tsx     # VERIFIED badge + wallet link
      common/
        Button.tsx                 # Styled button (primary/secondary/ghost variants)
        LoadingSpinner.tsx         # Pixel-art spinner animation
        Toast.tsx                  # Notification toast
        Modal.tsx                  # Modal overlay
    pages/
      HomePage.tsx
      PlayPage.tsx
      GamePage.tsx
      ResultsPage.tsx
      MatchDetailsPage.tsx
      ProfilePage.tsx
    scenes/
      BootScene.ts                 # Asset loading
      GameScene.ts                 # Main gameplay rendering
    networking/
      ColyseusClient.ts           # (from multiplayer-networking)
      Prediction.ts               # (from multiplayer-networking)
      Interpolation.ts            # (from multiplayer-networking)
    bridge/
      EventBridge.ts              # (from wallet-integration)
    styles/
      variables.css               # CSS custom properties
      animations.css              # Keyframe animations
```

### Design System

```css
/* variables.css */
:root {
  /* Colours */
  --bg-primary: #0A0A1A;         /* Deep navy — main background */
  --bg-secondary: #12122A;       /* Slightly lighter — cards, panels */
  --bg-surface: #1A1A3A;         /* Surface elements — inputs, dropdowns */
  --accent-yellow: #FFD700;      /* Primary accent — CTAs, highlights, active states */
  --accent-cyan: #4ECDC4;        /* Secondary accent — links, wallet, interactive */
  --accent-red: #FF4757;         /* Danger — low HP, arena shrink, errors */
  --accent-green: #2ED573;       /* Success — connected, verified, win */
  --text-primary: #FFFFFF;       /* Main text */
  --text-secondary: #888888;     /* Muted text, labels */
  --text-dim: #444466;           /* Very muted — disabled, placeholder */
  --border-default: #333355;     /* Default borders */
  --border-active: #FFD700;      /* Active/focused borders */

  /* Typography */
  --font-pixel: 'Press Start 2P', monospace;    /* Headings, game UI */
  --font-mono: 'JetBrains Mono', 'Fira Code', monospace; /* Body text, code */
  --font-size-xs: 0.625rem;     /* 10px — small labels */
  --font-size-sm: 0.75rem;      /* 12px — secondary text */
  --font-size-base: 0.875rem;   /* 14px — body text */
  --font-size-lg: 1rem;         /* 16px — emphasis */
  --font-size-xl: 1.5rem;       /* 24px — section headers */
  --font-size-2xl: 2rem;        /* 32px — page titles */
  --font-size-hero: 3rem;       /* 48px — hero text */

  /* Spacing */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;
  --space-2xl: 48px;

  /* Border radius */
  --radius-sm: 2px;
  --radius-md: 4px;
  --radius-lg: 8px;

  /* Transitions */
  --transition-fast: 100ms ease;
  --transition-normal: 200ms ease;
  --transition-slow: 400ms ease;
}
```

### BootScene Pattern (scenes/BootScene.ts)

```typescript
import Phaser from 'phaser';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    // Loading bar
    const width = this.cameras.main.width;
    const height = this.cameras.main.height;
    const progressBar = this.add.graphics();
    const progressBox = this.add.graphics();
    progressBox.fillStyle(0x333355, 0.8);
    progressBox.fillRect(width / 2 - 160, height / 2 - 15, 320, 30);

    this.load.on('progress', (value: number) => {
      progressBar.clear();
      progressBar.fillStyle(0xFFD700, 1);
      progressBar.fillRect(width / 2 - 155, height / 2 - 10, 310 * value, 20);
    });

    this.load.on('complete', () => {
      progressBar.destroy();
      progressBox.destroy();
    });

    // Character spritesheet
    this.load.spritesheet('soldier', 'assets/sprites/soldier-spritesheet.png', {
      frameWidth: 24,
      frameHeight: 32,
    });

    // Weapons (individual sprites or spritesheet)
    this.load.spritesheet('weapons', 'assets/sprites/weapons.png', {
      frameWidth: 16,
      frameHeight: 16,
    });

    // Projectiles
    this.load.spritesheet('projectiles', 'assets/sprites/projectiles.png', {
      frameWidth: 8,
      frameHeight: 8,
    });

    // Tileset
    this.load.image('arena-tiles', 'assets/tiles/arena-tileset.png');
    this.load.tilemapTiledJSON('arena-map', 'assets/tiles/arena-map.json');

    // UI
    this.load.image('hud-icons', 'assets/ui/hud-icons.png');
    this.load.bitmapFont('pixel', 'assets/fonts/pixel-font.png', 'assets/fonts/pixel-font.xml');
  }

  create() {
    // Define animations
    this.anims.create({
      key: 'idle',
      frames: this.anims.generateFrameNumbers('soldier', { start: 0, end: 3 }),
      frameRate: 6,
      repeat: -1,
    });

    this.anims.create({
      key: 'run',
      frames: this.anims.generateFrameNumbers('soldier', { start: 4, end: 9 }),
      frameRate: 10,
      repeat: -1,
    });

    this.anims.create({
      key: 'jump',
      frames: this.anims.generateFrameNumbers('soldier', { start: 10, end: 11 }),
      frameRate: 4,
      repeat: 0,
    });

    this.anims.create({
      key: 'wall_slide',
      frames: this.anims.generateFrameNumbers('soldier', { start: 12, end: 13 }),
      frameRate: 4,
      repeat: -1,
    });

    this.anims.create({
      key: 'shoot',
      frames: this.anims.generateFrameNumbers('soldier', { start: 14, end: 16 }),
      frameRate: 12,
      repeat: 0,
    });

    this.anims.create({
      key: 'death',
      frames: this.anims.generateFrameNumbers('soldier', { start: 17, end: 20 }),
      frameRate: 8,
      repeat: 0,
    });

    // Transition to GameScene
    this.scene.start('GameScene');
  }
}
```

### GameScene Rendering Loop Pattern (scenes/GameScene.ts)

```typescript
import Phaser from 'phaser';
import { GameState, PlayerState, ProjectileState } from '@arena/sim';
import { eventBridge, BRIDGE_EVENTS } from '../bridge/EventBridge';
import { colyseusManager } from '../networking/ColyseusClient';
import { PredictionManager } from '../networking/Prediction';

export class GameScene extends Phaser.Scene {
  private playerSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private projectileSprites: Map<string, Phaser.GameObjects.Graphics> = new Map();
  private weaponPickupSprites: Map<string, Phaser.GameObjects.Sprite> = new Map();
  private hud!: {
    hpBars: Map<string, Phaser.GameObjects.Graphics>;
    timerText: Phaser.GameObjects.BitmapText;
    scoreText: Phaser.GameObjects.BitmapText;
    weaponIcon: Phaser.GameObjects.Sprite;
    roundBanner: Phaser.GameObjects.BitmapText;
  };
  private prediction: PredictionManager = new PredictionManager();
  private localPlayerId: string = '';
  private lastState: GameState | null = null;

  constructor() {
    super({ key: 'GameScene' });
  }

  create() {
    // Draw map platforms
    this.drawMap();

    // Create HUD elements (fixed to camera)
    this.createHUD();

    // Listen for state updates from Colyseus
    colyseusManager.on('stateChange', (state: any) => {
      this.onServerState(state);
    });

    // Input capture
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      // Store aim position for input sending
    });
  }

  update(time: number, delta: number) {
    if (!this.lastState) return;

    // Get local input
    const input = this.captureInput();

    // Send to server (only on change)
    this.sendInputIfChanged(input);

    // Run local prediction
    const predictedState = this.prediction.predict(input, this.localPlayerId);
    if (!predictedState) return;

    // Render predicted state
    this.renderState(predictedState);
  }

  private renderState(state: GameState) {
    const displayOffset = this.prediction.getDisplayOffset();

    // Update player sprites
    for (const [id, player] of Object.entries(state.players)) {
      let sprite = this.playerSprites.get(id);
      if (!sprite) {
        sprite = this.add.sprite(player.x, player.y, 'soldier');
        sprite.setScale(3); // 24x32 → 72x96 display
        this.playerSprites.set(id, sprite);
      }

      // Position (with correction offset for local player)
      if (id === this.localPlayerId) {
        sprite.setPosition(
          player.x * 3 + displayOffset.x,
          player.y * 3 + displayOffset.y
        );
      } else {
        sprite.setPosition(player.x * 3, player.y * 3);
      }

      // Animation state
      if (!player.alive) {
        sprite.play('death', true);
      } else if (player.wallSliding) {
        sprite.play('wall_slide', true);
      } else if (!player.grounded) {
        sprite.play('jump', true);
      } else if (Math.abs(player.vx) > 0.5) {
        sprite.play('run', true);
      } else {
        sprite.play('idle', true);
      }

      // Facing direction
      sprite.setFlipX(!player.facingRight);

      // Update HP bar
      this.updateHPBar(id, player);
    }

    // Update projectiles
    this.renderProjectiles(state.projectiles);

    // Update HUD
    this.updateHUD(state);
  }

  private updateHPBar(playerId: string, player: PlayerState) {
    let bar = this.hud.hpBars.get(playerId);
    if (!bar) {
      bar = this.add.graphics();
      this.hud.hpBars.set(playerId, bar);
    }

    const sprite = this.playerSprites.get(playerId);
    if (!sprite) return;

    bar.clear();

    const barWidth = 30;
    const barHeight = 4;
    const x = sprite.x - barWidth / 2;
    const y = sprite.y - 55; // Above the sprite

    // Background
    bar.fillStyle(0x333333, 1);
    bar.fillRect(x, y, barWidth, barHeight);

    // HP fill
    const hpPercent = player.hp / 100;
    let color = 0x2ED573; // green
    if (hpPercent <= 0.25) color = 0xFF4757; // red
    else if (hpPercent <= 0.5) color = 0xFFD700; // yellow

    bar.fillStyle(color, 1);
    bar.fillRect(x, y, barWidth * hpPercent, barHeight);
  }

  private updateHUD(state: GameState) {
    // Timer
    const ticksRemaining = 1800 - (state.tick % 1800);
    const secondsRemaining = Math.ceil(ticksRemaining / 60);
    const minutes = Math.floor(secondsRemaining / 60);
    const seconds = secondsRemaining % 60;
    this.hud.timerText.setText(`${minutes}:${seconds.toString().padStart(2, '0')}`);

    // Color timer red when low
    if (secondsRemaining <= 10) {
      this.hud.timerText.setTint(0xFF4757);
    } else {
      this.hud.timerText.setTint(0xFFFFFF);
    }

    // Score
    const playerIds = Object.keys(state.players);
    if (playerIds.length === 2) {
      const s1 = state.scores[playerIds[0]] || 0;
      const s2 = state.scores[playerIds[1]] || 0;
      this.hud.scoreText.setText(`${s1} - ${s2}`);
    }
  }

  // ... additional methods for projectile rendering, effects, input capture, etc.
}
```

### Pixel Art Asset Specifications

The following pixel art assets are needed for the game. All should be exported as PNG with transparency.

#### Character Spritesheet (`soldier-spritesheet.png`)
- **Frame size:** 24x32 pixels per frame
- **Animation states and frames:**
  - `idle`: frames 0-3 (subtle breathing/sway, 4 frames)
  - `run`: frames 4-9 (full run cycle, 6 frames)
  - `jump`: frames 10-11 (ascend pose, descend pose)
  - `wall_slide`: frames 12-13 (clinging to wall, sliding)
  - `shoot`: frames 14-16 (draw/fire/recoil, 3 frames)
  - `death`: frames 17-20 (hit reaction, fall, landed, fade)
- **Colour palette:** limited palette (8-16 colours). Soldier/warrior hybrid aesthetic — helmet or hood, armour plates, visible weapon holster area.
- **Layout:** horizontal strip, all frames in one row. Total image: 504x32 (21 frames x 24px).
- **Required variants:** At minimum, 1 character design. Stretch: 3 skins (default soldier, knight, mage) in separate spritesheets or as additional rows.

#### Weapon Sprites (`weapons.png`)
- **Frame size:** 16x16 pixels per weapon
- **Weapons (5):** Pistol, Shotgun, Sniper, Rocket Launcher, SMG
- **Two versions per weapon:** held (angled, attached to player) + pickup (floating on map with glow outline)
- **Layout:** 10 frames (5 held + 5 pickup) in a horizontal strip. Total: 160x16.

#### Projectile Sprites (`projectiles.png`)
- **Frame size:** 8x8 pixels
- **Projectile types:** Pistol bullet (yellow dot), Shotgun pellet (smaller yellow dot), Sniper round (elongated cyan), Rocket (red-orange with trail), SMG bullet (small yellow dot)
- **Layout:** 5 frames. Total: 40x8.

#### Platform Tileset (`arena-tileset.png`)
- **Tile size:** 16x16 pixels (or 32x32 for more detail)
- **Required tiles:** solid block (top, middle, bottom, left, right, corners), thin platform (one-way), arena border/wall
- **Style:** industrial/sci-fi arena. Dark greys and blues with bright edge highlights.
- **Layout:** standard tileset grid, compatible with Tiled map editor export.

#### Arena Background
- **Size:** 800x600 pixels (full arena view)
- **Style:** dark arena interior with subtle depth. Could be parallax layers (far background, mid pillars, near details).
- **Colour:** predominantly `#0A0A1A` to `#12122A` range with subtle structural details.

---

## Open Questions

- [ ] Should the Phaser canvas be exactly 800x600 or dynamically sized? 800x600 gives a fixed arena, but dynamic sizing would better use ultrawide monitors. Recommend: fixed 800x600 game world, scaled to fit the viewport.
- [ ] Pixel font for Phaser: use a bitmap font (faster, crisper) or Phaser text with a web font? Bitmap font is more "pixel art authentic" but requires generating the font atlas. Recommend: bitmap font for in-game HUD, web font for React UI.
- [ ] Character scale factor: 2x (48x64) or 3x (72x96) display pixels? 2x may be too small on a 1920x1080 screen. 3x makes characters more visible but reduces the effective arena granularity. Need to test both.
- [ ] Should Phaser use Arcade physics at all, or purely render from the sim state? If purely rendering from sim, Phaser's physics system is unnecessary overhead. Recommend: disable Phaser physics entirely; use it only as a renderer.
- [ ] Match history on the profile page: where does this data come from? On-chain query (slow, requires indexer) or server-side cache (fast, but centralized). For MVP, likely server-side with optional on-chain verification.
- [ ] Toast notification library: build custom or use an existing one (react-hot-toast, sonner)? Custom keeps the design consistent. Existing saves time.
- [ ] Spritesheet creation: commission pixel art or use AI-generated + manual cleanup? Timeline is tight (13 days to hackathon). Placeholder rectangles first, then iterate on art.

---

## Notes

- The Chickenz reference game renders at a fixed resolution and scales to fit. This is the recommended approach for MoveShot to maintain consistent gameplay regardless of screen size.
- Phaser's `pixelArt: true` config + `roundPixels: true` is essential for crisp rendering. Without these, pixel art looks blurry due to sub-pixel rendering.
- The React-Phaser boundary is the trickiest architectural decision. Keep it clean: React owns all non-game UI (menus, wallet, pages), Phaser owns all in-game rendering (sprites, HUD, effects). The EventBridge is the ONLY communication channel. No direct React state access from Phaser scenes.
- For the hackathon demo video, the Results page and Match Details page with VIEW TX links will be the most impressive "blockchain integration" visual. Prioritize these pages looking polished even if the profile page is basic.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
