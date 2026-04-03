# Code Conventions

> Claude and all developers follow these on every task without being reminded.

## Naming

### TypeScript / React
- **Files:** kebab-case (`match-room.ts`, `game-scene.ts`, `weapon-nft.ts`)
- **Components:** PascalCase files and exports (`ConnectButton.tsx`, `MatchDetails.tsx`)
- **Functions:** camelCase (`recordMatch()`, `getPlayerStats()`)
- **Constants:** UPPER_SNAKE_CASE (`MAX_HP`, `TICK_RATE`, `WEAPON_TYPES`)
- **Types/Interfaces:** PascalCase (`GameState`, `PlayerState`, `WeaponNFT`)
- **Enums:** PascalCase name, PascalCase values (`WeaponType.Shotgun`, `Rarity.Legendary`)
- **Hooks:** camelCase with `use` prefix (`useWallet`, `useAutoSign`, `useMatchState`)

### Move (Smart Contracts)
- **Modules:** snake_case (`match_registry`, `weapon_nft`, `cosmetic_nft`)
- **Structs:** PascalCase (`MatchResult`, `WeaponNFT`, `PlayerProfile`)
- **Functions:** snake_case (`record_match()`, `mint_weapon()`, `get_inventory()`)
- **Constants:** UPPER_SNAKE_CASE (`MAX_WEAPON_TYPES`, `DEFAULT_ELO`)
- **Addresses:** use named addresses in Move.toml, never hardcode hex

### CSS / Design Tokens
- CSS variables: `--color-bg-primary`, `--color-accent-yellow`, `--font-pixel`
- Tailwind classes preferred over custom CSS where possible

## File & Folder Structure

```
initia-arena/
├── apps/
│   └── client/
│       └── src/
│           ├── main.tsx              # React entry, InterwovenKit provider
│           ├── App.tsx               # Router + layout
│           ├── scenes/               # Phaser scenes
│           │   ├── BootScene.ts
│           │   ├── MenuScene.ts
│           │   ├── GameScene.ts
│           │   └── ResultsScene.ts
│           ├── components/           # React components
│           │   ├── wallet/           # ConnectButton, WalletInfo, AutoSignToggle
│           │   ├── lobby/            # PlayerCard, ReadyButton, MatchmakingSpinner
│           │   ├── hud/              # HPBar, Timer, ScoreDisplay
│           │   └── ui/               # Shared UI (Button, Card, Badge, Modal)
│           ├── pages/                # Route pages
│           │   ├── HomePage.tsx
│           │   ├── PlayPage.tsx      # Lobby + matchmaking
│           │   ├── GamePage.tsx      # Phaser canvas wrapper
│           │   ├── ResultsPage.tsx
│           │   ├── ProfilePage.tsx
│           │   └── MatchDetailsPage.tsx
│           ├── hooks/                # Custom React hooks
│           │   ├── useWallet.ts
│           │   ├── useAutoSign.ts
│           │   ├── useTransaction.ts
│           │   └── useMatchState.ts
│           ├── providers/            # React context providers
│           │   └── InterwovenProvider.tsx
│           ├── lib/                  # Utilities
│           │   ├── event-bridge.ts   # React ↔ Phaser communication
│           │   ├── chain-config.ts   # Minitia chain configuration
│           │   └── constants.ts      # Shared constants
│           ├── assets/               # Static assets
│           │   ├── sprites/          # Character, weapon, projectile spritesheets
│           │   ├── tilemaps/         # Arena tile definitions
│           │   └── fonts/            # Pixel fonts
│           └── styles/               # Global CSS
│               └── globals.css
├── packages/
│   └── sim/
│       └── src/
│           ├── index.ts              # Exports: createInitialState(), step()
│           ├── types.ts              # GameState, PlayerState, all interfaces
│           ├── constants.ts          # Physics, weapon stats, arena params
│           ├── step.ts               # Main game loop (single step per tick)
│           ├── physics.ts            # Movement, gravity, collision
│           ├── projectiles.ts        # Projectile movement, hit detection
│           ├── weapons.ts            # Weapon pickups, damage, cooldowns
│           ├── stomp.ts              # Aerial slash / grapple mechanic
│           └── map.ts                # Arena layout, platforms, boundaries
├── services/
│   └── server/
│       └── src/
│           ├── index.ts              # Colyseus server entry
│           ├── rooms/
│           │   ├── MatchRoom.ts      # Game room with sim loop
│           │   └── LobbyRoom.ts      # Pre-match lobby
│           ├── matchmaking.ts        # Queue management
│           ├── protocol.ts           # Message type definitions
│           ├── attestation.ts        # ed25519 signing of match results
│           ├── chain-client.ts       # Submit txs to Minitia
│           └── bot-ai.ts             # Bot opponent logic
├── contracts/
│   └── arena/
│       ├── Move.toml                 # Package config with InitiaStdlib dep
│       └── sources/
│           ├── game_config.move      # Admin, server key, season
│           ├── match_registry.move   # Match results, player stats
│           ├── weapon_nft.move       # Weapon NFT resources
│           ├── cosmetic_nft.move     # Cosmetic NFT resources
│           └── player_profile.move   # Player profiles
├── .initia/
│   └── submission.json               # Hackathon submission metadata
├── context/                           # Arche project context (this folder)
└── .claude/                           # Claude Code config
```

## Patterns

### Data Fetching
- **Chain queries:** Use @initia/initia.js RESTClient for reading on-chain state
- **Game state:** Colyseus state sync — server pushes state every tick via WebSocket
- **UI state:** React hooks + local state. No global state management (Redux/Zustand) for MVP.

### React ↔ Phaser Communication
- Use EventBridge singleton (event-bridge.ts) with typed events
- React dispatches: WALLET_CONNECTED, AUTO_SIGN_ENABLED, EQUIP_CHANGED
- Phaser dispatches: MATCH_ENDED, ROUND_ENDED, PLAYER_KILLED
- Never import React into Phaser scenes or Phaser into React components directly

### Move Contract Patterns
- Use `entry` functions for all external calls (wallet/frontend can call these)
- Use `view` functions for read-only queries (no state mutation)
- Use `friend` functions for inter-module calls (e.g., match_registry calls player_profile)
- Store global state in module-level resources (e.g., GameConfig under admin address)
- Use Object model for NFTs (each NFT is a separate on-chain object with unique ID)

### Error Handling
- Game server: catch and log errors, never crash the room. Send error message to client.
- Frontend: toast notifications for user-facing errors. Console.error for debugging.
- Chain transactions: retry once on failure, show "Transaction Failed" toast with retry button.
- Never expose raw error messages to users — translate to plain English.

## Comments

- Only comment non-obvious logic (physics formulas, protocol decisions, Move quirks)
- No comments restating what the code does: `// increment counter` above `counter++`
- Use JSDoc for public function signatures in packages/sim (other packages import these)
- Move contracts: comment public entry functions explaining what they do and who can call them

## Formatting

- **Formatter:** Prettier (default config)
- **Linter:** ESLint with TypeScript rules
- **Tab size:** 2 spaces
- **Semicolons:** yes
- **Quotes:** single quotes
- **Trailing commas:** all
- **Line length:** 100 (soft limit)
- **Move:** use `movefmt` if available, otherwise manual formatting with 4-space indent
