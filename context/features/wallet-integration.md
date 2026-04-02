# Feature: Wallet Integration & Auto-Signing

> **Status:** `draft`
> **Phase:** v1
> **Last updated:** 2026-04-02

---

## Summary

InterwovenKit wallet connection with auto-signing for invisible blockchain UX in MoveShot. This feature is a **mandatory hackathon requirement** for INITIATE Season 1. It enables players to connect any supported wallet (MetaMask, Keplr, Phantom, or social login), then opt into auto-signing via Initia's Ghost Wallet system. Once enabled, all in-game blockchain transactions (match result recording, NFT minting, cosmetic equipping) happen invisibly with zero wallet popups. The entire flow is: connect wallet once, approve auto-signing once, then play indefinitely without ever seeing another blockchain interaction. This is what makes MoveShot feel like a traditional game rather than a Web3 app.

---

## Users

- **Players (crypto-native)** — already have MetaMask/Keplr installed. Connect their existing wallet, enable auto-signing, and play. They appreciate seeing their wallet address and on-chain stats.
- **Players (non-crypto)** — have never used a wallet. Use social login (Google/Apple via InterwovenKit's BYOW). The wallet is created behind the scenes. Auto-signing is enabled by default after social login.
- **Players (returning)** — reconnect their wallet on a return visit. Auto-signing session may have expired and needs re-approval.
- **Developers** — integrate wallet state with the Phaser game engine and Colyseus networking layer. Need clean hooks and an event bridge between React and Phaser.

---

## User Stories

- As a **player**, I want to click one button to connect my wallet so that I can start playing quickly.
- As a **player**, I want to choose from MetaMask, Keplr, Phantom, or social login so that I can use whatever I'm comfortable with.
- As a **player**, I want to enable auto-signing with one approval so that I never see wallet popups during gameplay.
- As a **player**, I want my wallet address displayed in my profile so that I can verify my on-chain identity.
- As a **player**, I want to disable auto-signing at any time so that I maintain control over my wallet.
- As a **non-crypto player**, I want to sign up with Google and never think about wallets so that the game feels normal.
- As a **developer**, I want type-safe hooks for wallet state and transaction sending so that integrating blockchain features is straightforward.
- As a **developer**, I want wallet connection state accessible from both React components and Phaser scenes so that the game can react to wallet events.

---

## Behaviour

### Happy Path

#### Initial Wallet Connection
1. Player loads MoveShot. The React app renders with `InterwovenKitProvider` wrapping the entire component tree.
2. Player sees a "Connect Wallet" button in the top-right corner of the home page.
3. Player clicks "Connect Wallet". InterwovenKit opens its modal overlay showing wallet options:
   - MetaMask (if browser extension detected)
   - Keplr (if browser extension detected)
   - Phantom (if browser extension detected)
   - Social Login (Google, Apple — always available)
4. Player selects their preferred wallet. The wallet extension prompts for connection approval (standard wallet connect flow).
5. On successful connection, InterwovenKit resolves with the player's `initiaAddress` (bech32 format, e.g., `init1abc...xyz`).
6. The "Connect Wallet" button changes to show a truncated address (e.g., `init1ab...xyz`) with a dropdown for wallet actions.
7. Wallet state is stored in React context via `useInterwovenKit()` hook. The connected state persists across page navigations within the session.

#### Auto-Signing Setup
1. After wallet connection, the app displays a prompt: "Enable Seamless Play" with an explanation: "Approve once to play without wallet popups. You can disable this anytime."
2. Player clicks "Enable Seamless Play".
3. The app calls:
   ```typescript
   await autoSign.enable(CHAIN_ID, {
     permissions: ['/initia.move.v1.MsgExecute'],
   });
   ```
4. This triggers **one wallet popup** asking the player to approve:
   - An `authz` grant: authorizes a Ghost Wallet (ephemeral key managed by InterwovenKit) to send `MsgExecute` transactions on the player's behalf.
   - A `feegrant` grant: allows the Ghost Wallet to pay gas fees using the player's native token balance.
5. Player approves the transaction in their wallet. The Ghost Wallet is now authorized.
6. Auto-signing is now active. The UI shows a green "Seamless Play: ON" indicator.
7. All subsequent `MsgExecute` transactions are signed by the Ghost Wallet automatically. Zero popups.
8. The auto-signing session persists until:
   - The player explicitly disables it (clicks "Disable Seamless Play").
   - The browser is closed / cookies are cleared.
   - The authz grant expires (if a time limit was set; recommend: no expiry for MVP).

#### Sending Transactions (Game → Chain)
1. A game event triggers an on-chain transaction (e.g., match result recording after a match ends).
2. The game calls the `requestTxSync` function from the wallet hook:
   ```typescript
   const result = await requestTxSync({
     chainId: CHAIN_ID,
     autoSign: isAutoSignEnabled,
     feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
     messages: [{
       typeUrl: '/initia.move.v1.MsgExecute',
       value: MsgExecute.fromPartial({
         sender: initiaAddress,
         module_address: CONTRACT_ADDRESS,
         module_name: 'arena',
         function_name: 'record_match',
         type_args: [],
         args: [
           bcs.serialize('address', winner),
           bcs.serialize('address', loser),
           bcs.serialize('vector<u8>', matchDataBytes),
         ],
       }),
     }],
   });
   ```
3. If auto-signing is enabled: the Ghost Wallet signs and broadcasts the transaction immediately. No popup. The function returns the tx hash.
4. If auto-signing is disabled: the player's wallet extension opens with a signing prompt. Player must manually approve. The function returns the tx hash after approval.
5. The UI shows a brief "Recording match on-chain..." toast, followed by "Match recorded!" with a link to view the transaction on InitiaScan.

#### React to Phaser Event Bridge
1. Wallet state lives in React (via InterwovenKit hooks). Phaser scenes run in a canvas element and have no direct React access.
2. A shared `EventBridge` singleton connects the two:
   ```typescript
   // Shared event bus
   class EventBridge {
     private emitter = new EventEmitter();
     emit(event: string, data?: any) { this.emitter.emit(event, data); }
     on(event: string, cb: Function) { this.emitter.on(event, cb); }
     off(event: string, cb: Function) { this.emitter.off(event, cb); }
   }
   export const eventBridge = new EventBridge();
   ```
3. React components emit wallet events: `eventBridge.emit('wallet:connected', { address })`, `eventBridge.emit('wallet:autoSignEnabled')`, `eventBridge.emit('tx:submitted', { hash })`.
4. Phaser scenes listen for these events to update in-game state (e.g., show "Verified" badge on the player's name plate after wallet connection).
5. Phaser scenes emit game events back to React: `eventBridge.emit('match:ended', { result })` triggers the transaction sending flow in a React component.

#### Disconnecting Wallet
1. Player clicks the wallet dropdown and selects "Disconnect".
2. The app calls InterwovenKit's disconnect method.
3. Auto-signing is automatically disabled (Ghost Wallet authorization is revoked on next interaction; locally, the session is cleared).
4. UI reverts to showing "Connect Wallet" button.
5. Player can still play without a wallet (gameplay is not gated), but match results will not be recorded on-chain and no NFT features are available.

### Edge Cases & Rules

- **Wallet not installed:** If the player selects MetaMask but the extension is not installed, InterwovenKit shows a "Get MetaMask" link. The modal remains open for the player to choose another option.
- **User rejects wallet connection:** The modal closes. No error is shown. The "Connect Wallet" button remains. Player can try again.
- **User rejects auto-signing approval:** The auto-signing feature remains disabled. Player can still play, but every on-chain transaction will require a manual wallet popup approval. A dismissible banner says "Enable Seamless Play for a better experience."
- **Auto-signing expired:** On app load, the app checks if the auto-signing session is still valid via `autoSign.isEnabled(CHAIN_ID)`. If expired, the UI shows auto-signing as OFF and prompts re-approval.
- **Transaction fails (insufficient gas):** The transaction hook catches the error and displays a toast: "Transaction failed — insufficient funds for gas. Please add INIT tokens to your wallet." A link to the testnet faucet is provided.
- **Transaction fails (contract error):** Toast displays the contract error message. The match result is still saved locally and can be retried.
- **Network change (wrong chain):** InterwovenKit handles chain switching. If the player is on the wrong network, the app prompts to switch to the Minitia chain. If the player declines, wallet features are disabled but gameplay continues.
- **Multiple tabs:** Auto-signing state is shared across tabs (stored in localStorage by InterwovenKit). Connecting in one tab reflects in others on the next state check.
- **Social login session expiry:** Social login sessions have their own timeout (managed by the OAuth provider). On expiry, the player is prompted to re-authenticate via the same social provider.
- **Wallet address changes (account switch in MetaMask):** InterwovenKit detects account changes and emits an event. The app updates the displayed address and clears any cached on-chain data for the previous address.

---

## Connections

- **Depends on:** Initia Minitia rollup deployed and accessible (chain_id, RPC endpoint, REST endpoint).
- **Triggers:** `core-gameplay` (wallet state determines if match results are recorded on-chain), `game-client-ui` (wallet UI components, profile page with on-chain stats).
- **Shares data with:** `multiplayer-networking` (wallet address is passed to Colyseus room on join for identity), `game-client-ui` (EventBridge for React-Phaser communication).

---

## MVP vs Full Version

| Aspect                  | MVP (v1)                                                       | Full Version                                                        |
|-------------------------|----------------------------------------------------------------|---------------------------------------------------------------------|
| Wallet options          | MetaMask, Keplr, Phantom, Social Login (via InterwovenKit)     | + WalletConnect, Leap, more social providers                        |
| Auto-signing            | Full Ghost Wallet flow with authz + feegrant                   | + Session duration controls, spending limits, per-action permissions |
| Transaction types       | `MsgExecute` only (match recording, NFT minting)               | + `MsgTransfer` for marketplace, `MsgStake` for VIP                 |
| Chain configuration     | Single Minitia testnet                                         | + Mainnet config, multi-chain support                               |
| Error handling          | Toast messages with retry                                      | + Transaction queue, retry with backoff, offline queue              |
| Wallet display          | Truncated address, connect/disconnect                          | + ENS-like name resolution, avatar, balance display                 |
| On-chain data           | Match results, basic profile stats                             | + NFT inventory display, marketplace integration                    |
| Security                | Basic authz grant                                              | + Time-limited grants, spending caps, revocation UI                  |

---

## Security Considerations

- **Never store private keys:** The app NEVER has access to the player's private key. All signing happens in the wallet extension or via the Ghost Wallet (whose key is managed by InterwovenKit's secure enclave, not our code).
- **Auto-signing permissions are scoped:** The authz grant only permits `/initia.move.v1.MsgExecute` with specific module addresses. It does NOT grant blanket permission to send tokens or interact with arbitrary contracts.
- **Ghost Wallet feegrant is bounded:** The feegrant should specify a `BasicAllowance` with a spend limit (e.g., 10 INIT) to prevent unlimited gas spending if the Ghost Wallet key is compromised. For MVP, monitor this and set a reasonable cap.
- **No wallet addresses in URLs:** Wallet addresses are never placed in URL query parameters or path segments (avoids logging in server access logs, browser history, analytics).
- **HTTPS only:** All RPC, REST, and WebSocket connections use TLS. The Vite config enforces HTTPS in production.
- **No sensitive data in localStorage:** Only the auto-signing session state is stored (not keys, not tokens). InterwovenKit handles its own secure storage.
- **Input sanitization:** Wallet addresses received from InterwovenKit are validated (bech32 format, `init1` prefix, correct length) before being used in any transaction construction.
- **Contract address verification:** The `CONTRACT_ADDRESS` used in `MsgExecute` is hardcoded (from environment variable) and never derived from user input. A modified client cannot redirect transactions to a different contract.
- **Rate limiting on-chain transactions:** The client enforces a minimum 5-second gap between transaction submissions to prevent accidental double-sends or abuse.

---

## Tasks

| Task # | Status | What needs to be done |
|--------|--------|-----------------------|
| T70    | `[ ]`  | Install InterwovenKit and peer dependencies: `pnpm add @initia/interwovenkit-react @initia/initia.js @initia/initia.proto @tanstack/react-query wagmi vite-plugin-node-polyfills` in `apps/client/` |
| T71    | `[ ]`  | Configure Vite for Node.js polyfills: add `nodePolyfills()` plugin to `vite.config.ts` for Buffer, process, and other Node.js globals required by `@initia/initia.js` |
| T72    | `[ ]`  | Create `apps/client/src/config/chain.ts`: export Minitia chain configuration object with `chain_id`, `rpc`, `rest`, `indexer` (if available), `fees` (gas price, native denom), `native_assets` (INIT token info). Values from environment variables with testnet defaults. |
| T73    | `[ ]`  | Create `apps/client/src/providers/InterwovenProvider.tsx`: wrap the app with `InterwovenKitProvider` configured with the Minitia chain config, default theme, and modal options. Include `QueryClientProvider` from `@tanstack/react-query` and `WagmiProvider`. |
| T74    | `[ ]`  | Create `apps/client/src/hooks/useWallet.ts`: custom hook wrapping `useInterwovenKit()`. Expose: `initiaAddress`, `isConnected`, `openConnect()`, `disconnect()`, `requestTxSync()`. Add bech32 address validation. Add error handling with user-friendly messages. |
| T75    | `[ ]`  | Create `apps/client/src/hooks/useAutoSign.ts`: custom hook for auto-signing lifecycle. Expose: `isAutoSignEnabled`, `enableAutoSign()`, `disableAutoSign()`, `checkAutoSignStatus()`. The `enableAutoSign` function calls `autoSign.enable(chainId, { permissions })` and handles success/failure. |
| T76    | `[ ]`  | Create `apps/client/src/hooks/useTransaction.ts`: custom hook for sending Move transactions. Accepts message parameters, constructs `MsgExecute`, calls `requestTxSync` with correct auto-sign config. Returns `{ send, isPending, txHash, error }`. Includes 5-second rate limiting. |
| T77    | `[ ]`  | Build wallet UI components in `apps/client/src/components/wallet/`: `ConnectButton.tsx` (shows "Connect Wallet" or truncated address), `AutoSignToggle.tsx` (toggle with status indicator), `WalletDropdown.tsx` (address, copy, disconnect, auto-sign toggle), `TransactionToast.tsx` (pending/success/error states with InitiaScan link). |
| T78    | `[ ]`  | Create `apps/client/src/bridge/EventBridge.ts`: singleton event emitter for React-to-Phaser communication. Define typed events: `wallet:connected`, `wallet:disconnected`, `wallet:autoSignEnabled`, `wallet:autoSignDisabled`, `tx:pending`, `tx:success`, `tx:error`, `match:ended`, `match:recorded`. |
| T79    | `[ ]`  | Write integration tests for wallet flow: mock InterwovenKit provider, test connect/disconnect cycle, test auto-sign enable/disable, test transaction construction with correct `MsgExecute` parameters, test EventBridge emit/receive across React and Phaser boundaries. |

---

## Implementation Guide

### File Structure

```
apps/client/
  src/
    config/
      chain.ts                  # Minitia chain configuration
      contracts.ts              # Contract addresses and module names
    providers/
      InterwovenProvider.tsx     # Root provider with InterwovenKit + React Query + Wagmi
    hooks/
      useWallet.ts              # Wallet connection hook
      useAutoSign.ts            # Auto-signing lifecycle hook
      useTransaction.ts         # Transaction sending hook
    components/
      wallet/
        ConnectButton.tsx        # Main connect/address button
        AutoSignToggle.tsx       # Auto-sign enable/disable toggle
        WalletDropdown.tsx       # Wallet info dropdown menu
        TransactionToast.tsx     # Transaction status notifications
    bridge/
      EventBridge.ts            # React ↔ Phaser event bus
    main.tsx                    # App entry — wraps with InterwovenProvider
```

### Chain Configuration (config/chain.ts)

```typescript
export const CHAIN_ID = import.meta.env.VITE_CHAIN_ID || "moveshot-1";
export const RPC_URL = import.meta.env.VITE_RPC_URL || "https://rpc.moveshot.initia.xyz";
export const REST_URL = import.meta.env.VITE_REST_URL || "https://rest.moveshot.initia.xyz";
export const NATIVE_DENOM = import.meta.env.VITE_NATIVE_DENOM || "umove";
export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "0x1";

export const MINITIA_CHAIN_CONFIG = {
  chainId: CHAIN_ID,
  chainName: "MoveShot Arena",
  rpc: RPC_URL,
  rest: REST_URL,
  bip44: { coinType: 118 },
  bech32Config: {
    bech32PrefixAccAddr: "init",
    bech32PrefixAccPub: "initpub",
    bech32PrefixValAddr: "initvaloper",
    bech32PrefixValPub: "initvaloperpub",
    bech32PrefixConsAddr: "initvalcons",
    bech32PrefixConsPub: "initvalconspub",
  },
  currencies: [{
    coinDenom: "INIT",
    coinMinimalDenom: NATIVE_DENOM,
    coinDecimals: 6,
  }],
  feeCurrencies: [{
    coinDenom: "INIT",
    coinMinimalDenom: NATIVE_DENOM,
    coinDecimals: 6,
    gasPriceStep: { low: 0.015, average: 0.025, high: 0.04 },
  }],
  stakeCurrency: {
    coinDenom: "INIT",
    coinMinimalDenom: NATIVE_DENOM,
    coinDecimals: 6,
  },
};
```

### InterwovenKit Provider Setup (providers/InterwovenProvider.tsx)

```typescript
import React from 'react';
import { InterwovenKitProvider } from '@initia/interwovenkit-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider, createConfig, http } from 'wagmi';
import { MINITIA_CHAIN_CONFIG, CHAIN_ID } from '../config/chain';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,       // 30 seconds
      refetchOnWindowFocus: false,
    },
  },
});

// Wagmi config for EVM wallet support via InterwovenKit
const wagmiConfig = createConfig({
  chains: [],  // InterwovenKit manages chains internally
  transports: {},
});

interface Props {
  children: React.ReactNode;
}

export function InterwovenProvider({ children }: Props) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <InterwovenKitProvider
          chainConfigs={[MINITIA_CHAIN_CONFIG]}
          defaultChainId={CHAIN_ID}
          theme="dark"
          modalOptions={{
            showBalance: false,    // Don't show token balance in modal
            showRecent: true,      // Show recently used wallets
          }}
        >
          {children}
        </InterwovenKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
```

### Wallet Hook (hooks/useWallet.ts)

```typescript
import { useInterwovenKit } from '@initia/interwovenkit-react';
import { useCallback, useMemo } from 'react';
import { eventBridge } from '../bridge/EventBridge';

export function useWallet() {
  const {
    initiaAddress,
    openConnect,
    disconnect: iwkDisconnect,
    requestTxSync,
    autoSign,
  } = useInterwovenKit();

  const isConnected = useMemo(() => !!initiaAddress, [initiaAddress]);

  const truncatedAddress = useMemo(() => {
    if (!initiaAddress) return '';
    return `${initiaAddress.slice(0, 8)}...${initiaAddress.slice(-4)}`;
  }, [initiaAddress]);

  const connect = useCallback(() => {
    openConnect();
  }, [openConnect]);

  const disconnect = useCallback(() => {
    iwkDisconnect();
    eventBridge.emit('wallet:disconnected');
  }, [iwkDisconnect]);

  // Emit wallet connected event when address becomes available
  // (useEffect in the component that consumes this hook)

  return {
    initiaAddress,
    isConnected,
    truncatedAddress,
    connect,
    disconnect,
    requestTxSync,
    autoSign,
  };
}
```

### Auto-Sign Hook (hooks/useAutoSign.ts)

```typescript
import { useState, useCallback, useEffect } from 'react';
import { useWallet } from './useWallet';
import { CHAIN_ID } from '../config/chain';
import { eventBridge } from '../bridge/EventBridge';

export function useAutoSign() {
  const { autoSign, isConnected } = useWallet();
  const [isAutoSignEnabled, setIsAutoSignEnabled] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check auto-sign status on mount and when wallet connects
  useEffect(() => {
    if (isConnected && autoSign) {
      const enabled = autoSign.isEnabled(CHAIN_ID);
      setIsAutoSignEnabled(enabled);
    } else {
      setIsAutoSignEnabled(false);
    }
  }, [isConnected, autoSign]);

  const enableAutoSign = useCallback(async () => {
    if (!autoSign) {
      setError('Wallet not connected');
      return false;
    }

    setIsEnabling(true);
    setError(null);

    try {
      await autoSign.enable(CHAIN_ID, {
        permissions: ['/initia.move.v1.MsgExecute'],
      });
      setIsAutoSignEnabled(true);
      eventBridge.emit('wallet:autoSignEnabled');
      return true;
    } catch (err: any) {
      if (err?.message?.includes('rejected') || err?.message?.includes('denied')) {
        setError('Auto-signing approval was declined. You can enable it later from settings.');
      } else {
        setError(`Failed to enable auto-signing: ${err?.message || 'Unknown error'}`);
      }
      return false;
    } finally {
      setIsEnabling(false);
    }
  }, [autoSign]);

  const disableAutoSign = useCallback(async () => {
    if (!autoSign) return;

    try {
      await autoSign.disable(CHAIN_ID);
      setIsAutoSignEnabled(false);
      eventBridge.emit('wallet:autoSignDisabled');
    } catch (err: any) {
      setError(`Failed to disable auto-signing: ${err?.message || 'Unknown error'}`);
    }
  }, [autoSign]);

  return {
    isAutoSignEnabled,
    isEnabling,
    error,
    enableAutoSign,
    disableAutoSign,
  };
}
```

### Transaction Hook (hooks/useTransaction.ts)

```typescript
import { useState, useCallback, useRef } from 'react';
import { MsgExecute } from '@initia/initia.proto/initia/move/v1/tx';
import { useWallet } from './useWallet';
import { useAutoSign } from './useAutoSign';
import { CHAIN_ID, NATIVE_DENOM, CONTRACT_ADDRESS } from '../config/chain';
import { eventBridge } from '../bridge/EventBridge';

const MIN_TX_INTERVAL_MS = 5000; // 5 seconds between transactions

interface SendTxParams {
  functionName: string;
  typeArgs?: string[];
  args?: Uint8Array[];
}

export function useTransaction() {
  const { initiaAddress, requestTxSync } = useWallet();
  const { isAutoSignEnabled } = useAutoSign();
  const [isPending, setIsPending] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastTxTime = useRef(0);

  const send = useCallback(async ({ functionName, typeArgs = [], args = [] }: SendTxParams) => {
    // Rate limiting
    const now = Date.now();
    if (now - lastTxTime.current < MIN_TX_INTERVAL_MS) {
      setError(`Please wait ${Math.ceil((MIN_TX_INTERVAL_MS - (now - lastTxTime.current)) / 1000)} seconds before sending another transaction.`);
      return null;
    }

    if (!initiaAddress || !requestTxSync) {
      setError('Wallet not connected');
      return null;
    }

    setIsPending(true);
    setTxHash(null);
    setError(null);
    eventBridge.emit('tx:pending', { functionName });

    try {
      const result = await requestTxSync({
        chainId: CHAIN_ID,
        autoSign: isAutoSignEnabled,
        feeDenom: isAutoSignEnabled ? NATIVE_DENOM : undefined,
        messages: [{
          typeUrl: '/initia.move.v1.MsgExecute',
          value: MsgExecute.fromPartial({
            sender: initiaAddress,
            module_address: CONTRACT_ADDRESS,
            module_name: 'arena',
            function_name: functionName,
            type_args: typeArgs,
            args: args,
          }),
        }],
      });

      const hash = result?.txHash || result?.transactionHash || '';
      setTxHash(hash);
      lastTxTime.current = Date.now();
      eventBridge.emit('tx:success', { hash, functionName });
      return hash;
    } catch (err: any) {
      const message = err?.message || 'Transaction failed';
      setError(message);
      eventBridge.emit('tx:error', { error: message, functionName });

      // Provide specific guidance for common errors
      if (message.includes('insufficient funds') || message.includes('insufficient fee')) {
        setError('Insufficient funds for gas fees. Visit the faucet to get testnet INIT tokens.');
      }

      return null;
    } finally {
      setIsPending(false);
    }
  }, [initiaAddress, requestTxSync, isAutoSignEnabled]);

  return {
    send,
    isPending,
    txHash,
    error,
  };
}
```

### Event Bridge (bridge/EventBridge.ts)

```typescript
type EventCallback = (...args: any[]) => void;

/**
 * Singleton event bridge connecting React components and Phaser scenes.
 * Both sides import the same instance and communicate via typed events.
 *
 * React → Phaser: wallet state, transaction results
 * Phaser → React: match events, UI triggers
 */
class EventBridge {
  private listeners: Map<string, Set<EventCallback>> = new Map();

  on(event: string, callback: EventCallback): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  off(event: string, callback: EventCallback): void {
    this.listeners.get(event)?.delete(callback);
  }

  emit(event: string, data?: any): void {
    this.listeners.get(event)?.forEach(cb => {
      try {
        cb(data);
      } catch (err) {
        console.error(`EventBridge error in handler for "${event}":`, err);
      }
    });
  }

  /** Remove all listeners for an event, or all listeners entirely. */
  clear(event?: string): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}

export const eventBridge = new EventBridge();

// Typed event names for auto-complete and safety
export const BRIDGE_EVENTS = {
  // React → Phaser
  WALLET_CONNECTED: 'wallet:connected',
  WALLET_DISCONNECTED: 'wallet:disconnected',
  AUTO_SIGN_ENABLED: 'wallet:autoSignEnabled',
  AUTO_SIGN_DISABLED: 'wallet:autoSignDisabled',
  TX_PENDING: 'tx:pending',
  TX_SUCCESS: 'tx:success',
  TX_ERROR: 'tx:error',

  // Phaser → React
  MATCH_ENDED: 'match:ended',
  MATCH_RECORDED: 'match:recorded',
  REQUEST_TX: 'request:tx',
} as const;
```

### Vite Configuration Additions (vite.config.ts)

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      // Required by @initia/initia.js
      include: ['buffer', 'process', 'stream', 'crypto', 'util'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    }),
  ],
  define: {
    // Some packages check for process.env.NODE_ENV
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
```

### ConnectButton Component Pattern (components/wallet/ConnectButton.tsx)

```typescript
import React from 'react';
import { useWallet } from '../../hooks/useWallet';

export function ConnectButton() {
  const { isConnected, truncatedAddress, connect, disconnect } = useWallet();

  if (!isConnected) {
    return (
      <button
        onClick={connect}
        className="btn-primary"
        style={{
          background: '#FFD700',
          color: '#0A0A1A',
          fontFamily: 'monospace',
          fontWeight: 'bold',
          padding: '8px 16px',
          borderRadius: '4px',
          border: 'none',
          cursor: 'pointer',
        }}
      >
        Connect Wallet
      </button>
    );
  }

  return (
    <div className="wallet-connected" style={{ position: 'relative' }}>
      <button
        onClick={() => {/* toggle dropdown */}}
        className="btn-secondary"
        style={{
          background: 'transparent',
          color: '#4ECDC4',
          fontFamily: 'monospace',
          padding: '8px 16px',
          borderRadius: '4px',
          border: '1px solid #4ECDC4',
          cursor: 'pointer',
        }}
      >
        {truncatedAddress}
      </button>
      {/* WalletDropdown renders here when open */}
    </div>
  );
}
```

### Environment Variables (.env)

```bash
# Minitia Chain Configuration
VITE_CHAIN_ID=moveshot-1
VITE_RPC_URL=https://rpc.moveshot.initia.xyz
VITE_REST_URL=https://rest.moveshot.initia.xyz
VITE_NATIVE_DENOM=umove
VITE_CONTRACT_ADDRESS=0x1

# Game Server
VITE_SERVER_URL=ws://localhost:2567

# InitiaScan (for transaction links)
VITE_EXPLORER_URL=https://scan.testnet.initia.xyz
```

---

## Open Questions

- [ ] Exact InterwovenKit version and API surface — the SDK may have breaking changes between versions. Pin to a specific version and test.
- [ ] Does `autoSign.enable()` return a promise or use a callback pattern? Verify against the latest InterwovenKit docs.
- [ ] What is the feegrant `BasicAllowance` spend limit for auto-signing? Too low = transactions fail after a few matches. Too high = risk if Ghost Wallet is compromised.
- [ ] Should social login users get auto-signing enabled by default (since the wallet is already custodial)? Reduces friction but removes user agency.
- [ ] How does InterwovenKit handle the Minitia custom chain config? Does it use `suggestChain` (Keplr pattern) or a different mechanism?
- [ ] What happens to in-progress matches if the wallet disconnects mid-game? Currently: gameplay continues, but the match result cannot be recorded on-chain. Should we queue the transaction for later?
- [ ] Do we need BCS (Binary Canonical Serialization) for encoding Move function arguments, or does `@initia/initia.js` handle this?

---

## Notes

- InterwovenKit is Initia's official wallet connection SDK. It wraps multiple wallet providers (MetaMask via EVM, Keplr/Leap via Cosmos, Phantom via Solana) into a unified interface. For MoveShot, we primarily use the Cosmos/Initia path.
- The auto-signing / Ghost Wallet pattern is unique to Initia and is a major UX differentiator. The hackathon judges specifically look for this integration. Make sure the demo video prominently shows the "one approval, zero popups" flow.
- The `vite-plugin-node-polyfills` is necessary because `@initia/initia.js` uses Node.js crypto and buffer APIs that are not available in the browser. Without this plugin, the app will crash on import.
- All contract addresses and chain config MUST come from environment variables, never hardcoded. This is enforced by `context/developer/SECURITY.md`.

---

## Archive

<!-- Outdated content goes here -- never delete, just move down -->
