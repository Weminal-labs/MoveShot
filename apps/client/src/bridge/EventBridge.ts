// Typed event bridge connecting React components and Phaser scenes.
// Both sides import the same singleton instance.
// React → Phaser: wallet state, transaction results
// Phaser → React: match events, UI triggers

export type EventMap = {
  // Wallet events (React → Phaser)
  WALLET_CONNECTED: { address: string };
  WALLET_DISCONNECTED: Record<string, never>;
  AUTO_SIGN_ENABLED: { chainId: string };
  AUTO_SIGN_DISABLED: { chainId: string };

  // Transaction events (React → Phaser / Phaser → React)
  TX_PENDING: { functionName: string };
  TX_SUCCESS: { hash: string; functionName: string };
  TX_ERROR: { error: string; functionName: string };

  // Game events (Phaser → React)
  MATCH_ENDED: { winner: number | null; scores: [number, number]; walletAddresses?: string[] };
  MATCH_RECORDED: { txHash: string };
  ROUND_ENDED: { winner: number | null; roundNumber: number };
  PLAYER_KILLED: { killerIndex: number; victimIndex: number; weapon: string };

  // Cosmetic events
  EQUIP_CHANGED: { slot: string; itemId: string };
};

type EventHandler<K extends keyof EventMap> = (data: EventMap[K]) => void;

class TypedEventBridge {
  private listeners: Map<string, Set<EventHandler<keyof EventMap>>> = new Map();

  emit<K extends keyof EventMap>(event: K, data: EventMap[K]): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((h) => {
        try {
          (h as EventHandler<K>)(data);
        } catch (err) {
          console.error(`[EventBridge] Error in handler for "${event}":`, err);
        }
      });
    }
  }

  on<K extends keyof EventMap>(event: K, handler: EventHandler<K>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler as EventHandler<keyof EventMap>);
    return () => this.off(event, handler);
  }

  off<K extends keyof EventMap>(event: K, handler: EventHandler<K>): void {
    this.listeners.get(event)?.delete(handler as EventHandler<keyof EventMap>);
  }

  clear(event?: keyof EventMap): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}

export const eventBridge = new TypedEventBridge();

// Typed event name constants for auto-complete
export const BRIDGE_EVENTS = {
  WALLET_CONNECTED: 'WALLET_CONNECTED',
  WALLET_DISCONNECTED: 'WALLET_DISCONNECTED',
  AUTO_SIGN_ENABLED: 'AUTO_SIGN_ENABLED',
  AUTO_SIGN_DISABLED: 'AUTO_SIGN_DISABLED',
  TX_PENDING: 'TX_PENDING',
  TX_SUCCESS: 'TX_SUCCESS',
  TX_ERROR: 'TX_ERROR',
  MATCH_ENDED: 'MATCH_ENDED',
  MATCH_RECORDED: 'MATCH_RECORDED',
  ROUND_ENDED: 'ROUND_ENDED',
  PLAYER_KILLED: 'PLAYER_KILLED',
  EQUIP_CHANGED: 'EQUIP_CHANGED',
} as const satisfies Record<keyof EventMap, keyof EventMap>;
