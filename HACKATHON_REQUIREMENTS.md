# Initia Hackathon -- Complete Submission Requirements Reference

Compiled: 2026-04-02
Sources: docs.initia.xyz/hackathon/*

---

## 1. SUBMISSION FILE: `.initia/submission.json`

**Location:** `<repo-root>/.initia/submission.json`

### Exact JSON Schema

```json
{
  "project_name": "<string, non-empty>",
  "repo_url": "<string, reachable public GitHub URL>",
  "commit_sha": "<string, exactly 40 hex characters>",
  "rollup_chain_id": "<string, non-empty, your appchain ID e.g. 'arena-1'>",
  "deployed_address": "<string, contract or module address>",
  "vm": "<string, one of: move | evm | wasm>",
  "native_feature": "<string, one of: auto-signing | interwoven-bridge | initia-usernames>",
  "core_logic_path": "<string, repo-relative path to main contract/module file>",
  "native_feature_frontend_path": "<string, repo-relative path to frontend file implementing native feature>",
  "demo_video_url": "<string, public Loom or YouTube URL, 1-3 minute walkthrough>"
}
```

### Field Validation Rules

| Field | Validation |
|-------|-----------|
| `project_name` | Non-empty string |
| `repo_url` | Must be reachable, must be public GitHub URL |
| `commit_sha` | Exactly 40 hexadecimal characters (full SHA, not short) |
| `rollup_chain_id` | Non-empty string, must match your deployed appchain |
| `deployed_address` | Contract address (EVM/Wasm) or module address (Move) |
| `vm` | Strictly one of: `move`, `evm`, `wasm` |
| `native_feature` | Strictly one of: `auto-signing`, `interwoven-bridge`, `initia-usernames` |
| `core_logic_path` | Repo-relative file path, MUST exist at `commit_sha` |
| `native_feature_frontend_path` | Repo-relative file path, MUST exist at `commit_sha` |
| `demo_video_url` | Public Loom or YouTube URL |

### Example for a 2D Shooter (Move VM + Auto-signing)

```json
{
  "project_name": "InitiArena",
  "repo_url": "https://github.com/youruser/initia-arena",
  "commit_sha": "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
  "rollup_chain_id": "arena-1",
  "deployed_address": "init1abc...xyz",
  "vm": "move",
  "native_feature": "auto-signing",
  "core_logic_path": "contracts/sources/arena.move",
  "native_feature_frontend_path": "frontend/src/Game.jsx",
  "demo_video_url": "https://www.youtube.com/watch?v=XXXXX"
}
```

---

## 2. README.md REQUIREMENTS

**Location:** Repository root `README.md`

### Mandatory Section Block (exact structure required)

```markdown
## Initia Hackathon Submission

- **Project Name**: [Your Project Name]

### Project Overview

[2-3 sentences: what the app does, the problem it solves, who it is for, why it is valuable.]

### Implementation Detail

- **The Custom Implementation**: Briefly describe the unique logic you added.
  What original functionality did you design and implement?
- **The Native Feature**: Which Interwoven feature did you use, and exactly how does
  it improve the user experience?

### How to Run Locally

[3-4 clear steps for a judge to run your frontend and connect it to a local environment.]
```

---

## 3. THREE MANDATORY TECHNICAL REQUIREMENTS

### Requirement 1: Appchain Deployment
Your project must run as its own Initia appchain with:
- Its own rollup identity (unique `chain_id`)
- Deployed application logic (smart contract or module)
- Running infrastructure (rollup node, OPinit executor, IBC relayer)

### Requirement 2: InterwovenKit Frontend
Your frontend MUST use `InterwovenKit` for:
- Wallet connection
- Transaction flows
- The app must reflect the core Initia user experience

### Requirement 3: Native Feature Implementation
Implement at least ONE of these three native features:

| Feature | Use Case | What It Does |
|---------|----------|-------------|
| `auto-signing` | Gaming, microtransactions, high-frequency | Ghost wallet signs txs without popups. Uses authz + feegrant. |
| `interwoven-bridge` | DeFi, cross-chain payments | Enables cross-chain asset movement between L1 and your rollup |
| `initia-usernames` | Social apps, P2P payments | Replaces hex addresses with human-readable usernames |

**For a 2D shooter game: `auto-signing` is the obvious choice** -- players need rapid, seamless transactions without wallet popups interrupting gameplay.

---

## 4. ORIGINALITY REQUIREMENT (CRITICAL)

> "Projects that only reproduce a Blueprint without meaningful customization are not eligible for prizes. Your submission should include clear custom logic, UX, or product differentiation."

You MUST go beyond the blueprint tutorials. Custom game mechanics, unique UX, original smart contract logic required.

---

## 5. REQUIRED REPOSITORY STRUCTURE

```
<repo-root>/
+-- .initia/
|   +-- submission.json          # Mandatory submission metadata
+-- README.md                     # Must contain required sections above
+-- <core_logic_path>             # Your smart contract (path in submission.json)
+-- <native_feature_frontend_path> # Frontend file with native feature (path in submission.json)
```

---

## 6. BLUEPRINT TUTORIALS (Reference Implementations)

Three official blueprints exist:

### BlockForge Game (Move VM) -- MOST RELEVANT
- **URL:** https://docs.initia.xyz/hackathon/examples/move-game
- **Native feature:** auto-signing
- **Description:** On-chain game with inventory (shards/relics), demonstrates invisible UX
- **Key pattern:** Ghost wallet via authz + feegrant for popup-free gameplay

### MiniBank (EVM)
- **URL:** https://docs.initia.xyz/hackathon/examples/evm-bank
- **Native feature:** interwoven-bridge
- **Description:** Cross-chain banking/DeFi demo

### MemoBoard (Wasm)
- **URL:** https://docs.initia.xyz/hackathon/examples/wasm-social
- **Native feature:** initia-usernames
- **Description:** Social messaging board with human-readable names

---

## 7. APPCHAIN SETUP -- STEP BY STEP

### Prerequisites
- Docker Desktop (running)
- Go 1.22+
- Track-specific: Move (none), EVM (Foundry/Forge), Wasm (Rust/Cargo)

### Core CLIs
- `weave` -- orchestration CLI for rollup management
- `initiad` -- L1 node CLI
- `minitiad` -- L2 rollup node CLI
- `jq` -- JSON processing

### Installation via AI Agent Skills
```bash
npx skills add initia-labs/agent-skills
```
Then prompt: "Using the `initia-appchain-dev` skill, please set up my environment for the MOVE track."

### Manual Setup Sequence

#### A. Reset any existing state
```bash
rm -rf ~/.weave ~/.initia ~/.minitia ~/.opinit
docker rm -f weave-relayer || true
```

#### B. Interactive configuration
```bash
weave init
```

During `weave init`:
1. Generate new Gas Station account
2. Fund via https://app.testnet.initia.xyz/faucet
3. Type `continue`
4. Choose "Launch a new rollup"
5. Select "Testnet (initiation-2)"
6. Choose VM: Move (for gaming)
7. Set chain ID (e.g., `arena-1`) -- SAVE THIS
8. Accept defaults for gas denom (`umin`), moniker (`operator`)
9. Accept defaults for submission interval (`1m`), finalization (`168h`)
10. Select "Initia L1" for block data, "Enable" oracle
11. Generate new system keys
12. Use default preset for account funding
13. Leave fee whitelist empty
14. Add Gas Station to genesis: Yes
15. Genesis balance: `1000000000000000000000000` (10^24)
    - **MOVE TRACK WARNING:** Use `10000000000000000000` (10^19) to avoid u64 overflow
16. No additional genesis accounts
17. Type `continue`, then `y` to sign

#### C. OPinit Executor
```bash
weave opinit init executor
# Accept defaults, use detected keys, generate Oracle Bridge Executor key
# Tab for listener (localhost:3000), accept L1 defaults
# Tab for Rollup RPC (http://localhost:26657)

weave opinit start executor -d
```

#### D. IBC Relayer
```bash
weave relayer init
# Select your Local Rollup
# Tab for RPC (http://localhost:26657) and REST (http://localhost:1317)
# Select minimal IBC channels, Space to select all, Enter
# Yes for challenger key

weave relayer start -d
```

#### E. Import Gas Station Keys
```bash
MNEMONIC=$(jq -r '.common.gas_station.mnemonic' ~/.weave/config.json)

# Import into L1
initiad keys add gas-station --recover --keyring-backend test \
  --coin-type 60 --key-type eth_secp256k1 --source <(echo -n "$MNEMONIC")

# Import into L2
minitiad keys add gas-station --recover --keyring-backend test \
  --coin-type 60 --key-type eth_secp256k1 --source <(echo -n "$MNEMONIC")
```

#### F. Verify
```bash
initiad keys list --keyring-backend test
minitiad keys list --keyring-backend test
```

#### G. After computer restart
```bash
weave rollup start -d
weave opinit start executor -d
```

---

## 8. MOVE CONTRACT DEVELOPMENT (for Gaming Track)

### Create project
```bash
mkdir -p contracts
cd contracts
minitiad move new <package_name>
```

### Move.toml template
```toml
[package]
name = "<package_name>"
version = "0.0.1"

[dependencies]
InitiaStdlib = { git = "https://github.com/initia-labs/movevm.git", subdir = "precompile/modules/initia_stdlib", rev = "main" }

[addresses]
<package_name> = "_"
std = "0x1"
```

### Build and test
```bash
minitiad move build --language-version=2.1 \
  --named-addresses <package>=<YOUR_HEX_ADDRESS_WITH_0X_PREFIX>

minitiad move test --language-version=2.1 \
  --named-addresses <package>=<YOUR_HEX_ADDRESS_WITH_0X_PREFIX>
```

### Deploy
```bash
minitiad move deploy --build \
  --language-version=2.1 \
  --named-addresses <package>=<YOUR_HEX_ADDRESS_WITH_0X_PREFIX> \
  --from gas-station \
  --keyring-backend test \
  --chain-id <YOUR_APPCHAIN_ID> \
  --gas auto --gas-adjustment 1.4 --yes
```

### Execute transactions
```bash
minitiad tx move execute <MODULE_ADDRESS> <module_name> <function_name> \
  --from gas-station \
  --keyring-backend test \
  --chain-id <YOUR_APPCHAIN_ID> \
  --gas auto --gas-adjustment 1.4 --yes \
  --args '[]' --type-args '[]'
```

### Query state
```bash
minitiad query move resource <WALLET_ADDRESS> <MODULE_HEX>::<module>::<StructName>
```

---

## 9. FRONTEND SETUP (InterwovenKit + React)

### Scaffold
```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install @initia/initia.js @initia/interwovenkit-react \
  @tanstack/react-query wagmi buffer util
npm install -D vite-plugin-node-polyfills
```

### Key packages
- `@initia/interwovenkit-react` -- wallet connection, tx flows, auto-sign
- `@initia/initia.js` -- Initia SDK (RESTClient, AccAddress, etc.)
- `@initia/initia.proto` -- protobuf message types (MsgExecute for Move)
- `@tanstack/react-query` -- required peer dependency
- `wagmi` -- required peer dependency

### vite.config.js
```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({ globals: { Buffer: true, process: true } }),
  ],
})
```

### Provider setup (main.jsx pattern)
```jsx
import { InterwovenKitProvider, TESTNET, injectStyles } from '@initia/interwovenkit-react'
import '@initia/interwovenkit-react/styles.css'
import InterwovenKitStyles from '@initia/interwovenkit-react/styles.js'

injectStyles(InterwovenKitStyles)

// customChain object must include:
// chain_id, chain_name, pretty_name, bech32_prefix, network_type,
// apis (rpc, rest, indexer), fees, staking, metadata, native_assets

<InterwovenKitProvider
  {...TESTNET}
  enableAutoSign={true}                    // <-- enables auto-signing
  defaultChainId={customChain.chain_id}
  customChain={customChain}
  customChains={[customChain]}
>
  {children}
</InterwovenKitProvider>
```

### Key hooks from InterwovenKit
```js
const {
  initiaAddress,      // connected wallet's bech32 address
  openConnect,        // opens wallet connection modal
  openWallet,         // opens wallet info modal
  requestTxSync,      // send transaction and wait for result
  autoSign,           // auto-sign controller object
} = useInterwovenKit()

// Auto-sign state
autoSign.isEnabledByChain[CHAIN_ID]  // boolean
autoSign.enable(CHAIN_ID, { permissions: ['/initia.move.v1.MsgExecute'] })
autoSign.disable(CHAIN_ID)
```

### Sending Move transactions from frontend
```jsx
import { MsgExecute } from '@initia/initia.proto/initia/move/v1/tx'

await requestTxSync({
  chainId: CHAIN_ID,
  autoSign: isAutoSignEnabled,
  feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
  messages: [{
    typeUrl: '/initia.move.v1.MsgExecute',
    value: MsgExecute.fromPartial({
      sender: initiaAddress,
      moduleAddress: MODULE_ADDRESS,
      moduleName: '<module_name>',
      functionName: '<function_name>',
      typeArgs: [],
      args: [],
    }),
  }],
})
```

---

## 10. AUTO-SIGNING DEEP DIVE (for Gaming)

### How it works
1. User connects wallet via InterwovenKit
2. App calls `autoSign.enable(chainId, { permissions: [...] })`
3. User signs ONE approval tx granting authz + feegrant to a derived "Ghost Wallet"
4. All subsequent matching txs are signed automatically by Ghost Wallet
5. No popups during gameplay

### Security model
- Ghost Wallet is derived per-origin (each app gets separate ghost wallet)
- Only pre-authorized message types can be auto-signed
- Permissions expire after set duration
- User can revoke anytime via `autoSign.disable(chainId)`

### Frontend implementation checklist
1. Set `enableAutoSign={true}` on `<InterwovenKitProvider>`
2. Add toggle UI for users to enable/disable auto-sign
3. Call `autoSign.enable(CHAIN_ID, { permissions: ['/initia.move.v1.MsgExecute'] })`
4. Pass `autoSign: true` and `feeDenom` in `requestTxSync` calls
5. Handle edge case: if disable fails with "authorization not found", enable then disable

---

## 11. DEMO VIDEO REQUIREMENTS

- Duration: 1-3 minutes
- Platform: Loom or YouTube (public URL)
- Content: Walkthrough of your application
- Security: Do NOT show API keys, credentials, or .env contents

---

## 12. AI TRACK SPECIFIC GUIDANCE

If using AI features in the game:
- AI inference does NOT need to run on-chain
- Use offchain AI services (OpenAI, Anthropic, Gemini) for content generation
- Use on-chain for: ownership, state, rewards, payments, access control
- Mocked/cached AI outputs are acceptable if disclosed
- NEVER commit API keys to GitHub or expose in video/screenshots
- Store credentials in `.env` or secret managers

---

## 13. KEY REPOSITORIES AND RESOURCES

| Resource | URL |
|----------|-----|
| Example implementations | github.com/initia-labs/examples |
| InterwovenKit SDK | github.com/initia-labs/interwovenkit |
| initia.js SDK | github.com/initia-labs/initia.js |
| Weave CLI | github.com/initia-labs/weave |
| Full docs index | https://docs.initia.xyz/llms.txt |
| Testnet faucet | https://app.testnet.initia.xyz/faucet |
| Local rollup indexer | http://localhost:8080 |
| Local RPC | http://localhost:26657 |
| Local REST | http://localhost:1317 |

---

## 14. TRACK RECOMMENDATIONS

| Track | VM | Rationale |
|-------|-----|----------|
| Gaming/Consumer | Move | Complex on-chain logic, object-oriented assets |
| DeFi/Institutional | EVM (Solidity) | Ethereum tooling compatibility |
| AI/Tooling | Wasm (Rust) | Backend-heavy apps, agents |

**For 2D shooter: Move VM + auto-signing is the recommended path.**

---

## 15. QUICK CHECKLIST FOR SUBMISSION

- [ ] Appchain running with unique rollup chain ID
- [ ] Smart contract/module deployed on appchain
- [ ] Frontend uses InterwovenKit for wallet + transactions
- [ ] At least one native feature implemented (auto-signing for games)
- [ ] Custom logic beyond blueprint (original game mechanics)
- [ ] `.initia/submission.json` with all 10 fields correctly filled
- [ ] `README.md` with all four required sections
- [ ] Both file paths in submission.json exist at the commit SHA
- [ ] Demo video (1-3 min) uploaded to Loom or YouTube
- [ ] No API keys or secrets in repo or video
- [ ] Repository is public on GitHub
