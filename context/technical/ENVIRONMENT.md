# Environment Variables

> Never commit real values. This file documents what variables are needed and why.

## Required

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_CHAIN_ID` | Minitia rollup chain ID | `arena-1` |
| `VITE_MODULE_ADDRESS` | Deployed Move module address | `0x1a2b3c...` |
| `VITE_RPC_URL` | Minitia RPC endpoint | `http://localhost:26657` |
| `VITE_REST_URL` | Minitia REST endpoint | `http://localhost:1317` |
| `VITE_INDEXER_URL` | Minitia indexer endpoint | `http://localhost:8080` |
| `VITE_WS_URL` | Colyseus game server WebSocket | `ws://localhost:2567` |
| `VITE_GAS_DENOM` | Gas denomination on rollup | `umin` |
| `PORT` | Colyseus server port (server-side) | `2567` |
| `SIGNER_MNEMONIC` | Server signing key for match attestations | *(never commit)* |

## Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `CF_ACCOUNT_ID` | Cloudflare account (production) | — |
| `CF_API_TOKEN` | Cloudflare API token (production) | — |
| `NODE_ENV` | Environment flag | `development` |

## Setup Instructions

### Local Development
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
6. Copy `.env.example` to `.env.local` and fill in values from your rollup config

### After Computer Restart
```
weave rollup start -d
weave opinit start executor -d
```

### Production (Cloudflare)
- Set secrets via Cloudflare dashboard or `wrangler secret put`
- Never expose mnemonics or private keys in environment variables accessible to the client
