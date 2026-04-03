# Environment Variables

> Never commit real values. This file documents what variables are needed and why.

## Required

### Client (apps/client/)

| Variable | Description | Example | Set in |
|----------|-------------|---------|--------|
| `VITE_CHAIN_ID` | Minitia rollup chain ID | `arena-1` | .env.local |
| `VITE_RPC_URL` | Minitia RPC endpoint | `http://localhost:26657` | .env.local |
| `VITE_REST_URL` | Minitia REST endpoint | `http://localhost:1317` | .env.local |
| `VITE_INDEXER_URL` | Minitia indexer endpoint | `http://localhost:8080` | .env.local |
| `VITE_WS_URL` | Colyseus game server WebSocket | `ws://localhost:2567` | .env.local |
| `VITE_GAS_DENOM` | Gas denomination on rollup | `umin` | .env.local |
| `VITE_GAS_PRICE` | Gas price in gas_denom per unit | `0.0025` | .env.local |
| `VITE_GAME_CONFIG_ADDRESS` | Deployed game_config module addr | `0x1a2b...` | .env.local |
| `VITE_MATCH_REGISTRY_ADDRESS` | Deployed match_registry module addr | `0x1a2b...` | .env.local |
| `VITE_PLAYER_PROFILE_ADDRESS` | Deployed player_profile module addr | `0x1a2b...` | .env.local |
| `VITE_WEAPON_NFT_ADDRESS` | Deployed weapon_nft module addr | `0x1a2b...` | .env.local |
| `VITE_COSMETIC_NFT_ADDRESS` | Deployed cosmetic_nft module addr | `0x1a2b...` | .env.local |

### Server (services/server/)

| Variable | Description | Example | Set in |
|----------|-------------|---------|--------|
| `PORT` | Colyseus server port | `2567` | .env.local |
| `SERVER_PRIVATE_KEY` | ed25519 private key (hex) for match signing | *(never commit)* | .env.local |
| `VITE_RPC_URL` | Minitia RPC for server attestation | `http://localhost:26657` | .env.local |
| `VITE_GAME_CONFIG_ADDRESS` | Same as client | `0x1a2b...` | .env.local |
| `VITE_MATCH_REGISTRY_ADDRESS` | Same as client | `0x1a2b...` | .env.local |

## Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `CF_ACCOUNT_ID` | Cloudflare account (production) | — |
| `CF_API_TOKEN` | Cloudflare API token (production) | — |
| `NODE_ENV` | Environment flag | `development` |
| `DEBUG` | Enable verbose logging | — |

## Setup Instructions

### Local Development — Blockchain Setup (Phase 3 / T25)
1. Run `weave init` to configure your Minitia rollup — this generates keys in `~/.weave/config.json`
2. Start rollup: `weave rollup start -d`
3. Start OPinit executor: `weave opinit start executor -d`
4. Fund gas station wallet via https://app.testnet.initia.xyz/faucet
5. Import gas station key:
   ```
   MNEMONIC=$(jq -r '.common.gas_station.mnemonic' ~/.weave/config.json)
   minitiad keys add gas-station --recover --keyring-backend test \
     --coin-type 60 --key-type eth_secp256k1 --source <(echo -n "$MNEMONIC")
   ```
6. Deploy Move modules and record contract addresses

### Local Development — Client & Server Setup
1. Copy `apps/client/.env.example` to `apps/client/.env.local`
2. Copy `services/server/.env.example` to `services/server/.env.local`
3. Fill in all chain config vars from your Minitia rollup (RPC, REST, INDEXER URLs, chain_id)
4. Fill in deployed module addresses (VITE_GAME_CONFIG_ADDRESS, etc.)
5. Generate server attestation key:
   ```
   node -e "const { randomPrivateKey } = require('@noble/ed25519'); console.log(Buffer.from(randomPrivateKey()).toString('hex'))"
   ```
   Paste output into `SERVER_PRIVATE_KEY` in `services/server/.env.local`
6. Run `pnpm install` from root
7. Start server: `pnpm --filter @arena/server dev`
8. Start client: `pnpm --filter @arena/client dev`

### After Computer Restart
```
weave rollup start -d
weave opinit start executor -d
pnpm --filter @arena/server dev
pnpm --filter @arena/client dev
```

### Production (Cloudflare)
- Set secrets via Cloudflare dashboard or `wrangler secret put`
- Never expose mnemonics or private keys in environment variables accessible to the client
- CLIENT vars (VITE_*) are bundled into browser; never include private data
- SERVER vars (SERVER_PRIVATE_KEY, etc.) stay on backend only
