type EventMap = {
  WALLET_CONNECTED: { address: string };
  AUTO_SIGN_ENABLED: { chainId: string };
  EQUIP_CHANGED: { slot: string; itemId: string };
  MATCH_ENDED: { winner: number | null; scores: [number, number] };
  ROUND_ENDED: { winner: number | null; roundNumber: number };
  PLAYER_KILLED: { killerIndex: number; victimIndex: number; weapon: string };
};

type EventHandler<K extends keyof EventMap> = (data: EventMap[K]) => void;

class EventBridge {
  private listeners: Map<string, Set<EventHandler<keyof EventMap>>> = new Map();

  emit<K extends keyof EventMap>(event: K, data: EventMap[K]): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((h) => (h as EventHandler<K>)(data));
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
}

export const eventBridge = new EventBridge();
