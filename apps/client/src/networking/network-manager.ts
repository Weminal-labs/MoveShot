import { Client, Room } from 'colyseus.js';
import { GameState } from '@arena/sim';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'ws://localhost:2567';

export interface MatchJoinOptions {
  username?: string;
  walletAddress?: string;
  mode?: 'quickplay' | 'private';
}

export interface ServerGameStateMsg {
  state: GameState;
  tick: number;
}

export type NetworkEventMap = {
  welcome: { playerIndex: 0 | 1; roomCode: string };
  gameState: ServerGameStateMsg;
  roundStart: { round: number };
  roundEnd: { winner: number | null };
  matchEnd: {
    winner: number | null;
    winnerName: string | null;
    scores: [number, number];
    forfeit: boolean;
    attestation?: {
      matchId: string;
      winner: string;
      loser: string;
      winnerScore: number;
      loserScore: number;
      signatureHex: string;
    };
  };
  error: { code: string; message: string };
  bot_offer: { message: string; autoAcceptIn: number };
  bot_joined: { playerIndex: 0 | 1 };
  disconnected: undefined;
};

type NetworkHandler<K extends keyof NetworkEventMap> = (data: NetworkEventMap[K]) => void;

class NetworkManager {
  private client: Client;
  private room: Room | null = null;
  private handlers = new Map<string, Set<(...args: unknown[]) => void>>();

  constructor() {
    this.client = new Client(SERVER_URL);
  }

  /** Join quickplay — finds an existing room or creates one. */
  async joinQuickplay(opts: MatchJoinOptions = {}): Promise<Room> {
    this.room = await this.client.joinOrCreate('match', {
      username: opts.username ?? 'Player',
      walletAddress: opts.walletAddress,
      mode: 'quickplay',
    });
    this.bindRoomEvents(this.room);
    return this.room;
  }

  /** Create a private room and get a room code. */
  async createPrivateRoom(opts: MatchJoinOptions = {}): Promise<Room> {
    this.room = await this.client.create('match', {
      username: opts.username ?? 'Player',
      walletAddress: opts.walletAddress,
      mode: 'private',
    });
    this.bindRoomEvents(this.room);
    return this.room;
  }

  /** Join a private room by 6-character code. */
  async joinByCode(code: string, opts: MatchJoinOptions = {}): Promise<Room> {
    // Room code IS the room ID for simplicity (server generates code from room ID)
    // Colyseus rooms are also findable by the code stored in metadata via filterBy
    this.room = await this.client.joinById(code, {
      username: opts.username ?? 'Player',
      walletAddress: opts.walletAddress,
    });
    this.bindRoomEvents(this.room);
    return this.room;
  }

  sendInput(payload: {
    left: boolean; right: boolean; jump: boolean; shoot: boolean;
    interact: boolean; aimAngle: number;
  }): void {
    this.room?.send('input', payload);
  }

  acceptBot(): void {
    this.room?.send('bot_accept');
  }

  leave(): void {
    this.room?.leave();
    this.room = null;
  }

  on<K extends keyof NetworkEventMap>(event: K, handler: NetworkHandler<K>): () => void {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler as (...args: unknown[]) => void);
    return () => this.off(event, handler);
  }

  off<K extends keyof NetworkEventMap>(event: K, handler: NetworkHandler<K>): void {
    this.handlers.get(event)?.delete(handler as (...args: unknown[]) => void);
  }

  private emit<K extends keyof NetworkEventMap>(event: K, data: NetworkEventMap[K]): void {
    this.handlers.get(event)?.forEach((h) => h(data));
  }

  private bindRoomEvents(room: Room): void {
    // Typed message listeners
    const msgs: Array<keyof NetworkEventMap> = [
      'welcome', 'gameState', 'roundStart', 'roundEnd', 'matchEnd',
      'error', 'bot_offer', 'bot_joined',
    ];
    for (const msg of msgs) {
      room.onMessage(msg, (data) => this.emit(msg, data as NetworkEventMap[typeof msg]));
    }

    room.onLeave(() => this.emit('disconnected', undefined));
  }

  get currentRoom(): Room | null {
    return this.room;
  }
}

// Singleton instance
export const networkManager = new NetworkManager();
