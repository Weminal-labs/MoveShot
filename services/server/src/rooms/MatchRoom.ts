import { Room, Client } from 'colyseus';
import {
  GameState, InputState, step, createInitialState, createDefaultMap,
  MatchPhase, TICK_RATE,
} from '@arena/sim';
import { ClientMsg, ServerMsg, InputPayload } from '../protocol';
import { BotAI } from '../bot-ai';
import { signMatchResult } from '../attestation';
import { v4 as uuidv4 } from 'uuid';

const BOT_OFFER_DELAY_MS = 15_000;
const RECONNECT_WINDOW_S = 5;
const ROOM_DISPOSAL_DELAY_MS = 10_000;

interface PlayerMeta {
  username: string;
  playerIndex: 0 | 1;
  isBot: boolean;
}

export class MatchRoom extends Room {
  maxClients = 2;

  private gameState!: GameState;
  private map = createDefaultMap();
  private inputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private prevInputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private playerMeta = new Map<string, PlayerMeta>();
  private tickInterval?: ReturnType<typeof setInterval>;
  private botOfferTimer?: ReturnType<typeof setTimeout>;
  private botAI?: BotAI;
  private botPlayerIndex?: 0 | 1;
  private serverTick = 0;
  private isPrivate = false;
  private roomCode = '';
  // wallet addresses indexed by playerIndex — set when client joins with walletAddress option
  private walletAddresses: [string | null, string | null] = [null, null];

  onCreate(options: { mode?: string; username?: string }): void {
    this.isPrivate = options.mode === 'private';
    this.roomCode = this.generateRoomCode();
    this.setMetadata({ mode: options.mode ?? 'quickplay', roomCode: this.roomCode });

    // Register input handler
    this.onMessage(ClientMsg.Input, (client: Client, payload: InputPayload) => {
      this.handleInput(client, payload);
    });

    this.onMessage(ClientMsg.Ready, (client: Client) => {
      console.log(`[match:${this.roomId}] ${client.sessionId} ready`);
    });

    console.log(`[match:${this.roomId}] room created (code: ${this.roomCode})`);
  }

  onJoin(client: Client, options: { username?: string; walletAddress?: string } = {}): void {
    const idx = this.playerMeta.size as 0 | 1;
    this.playerMeta.set(client.sessionId, {
      username: options.username ?? `Player${idx + 1}`,
      playerIndex: idx,
      isBot: false,
    });

    // Store wallet address for on-chain match recording
    if (options.walletAddress) {
      this.walletAddresses[idx] = options.walletAddress;
    }

    console.log(`[match:${this.roomId}] ${client.sessionId} joined as P${idx}`);

    // Send welcome with player index + room code
    client.send('welcome', { playerIndex: idx, roomCode: this.roomCode });

    if (this.clients.length === 1) {
      // First player waiting — start bot offer timer
      this.botOfferTimer = setTimeout(() => {
        this.offerBotMatch(client);
      }, BOT_OFFER_DELAY_MS);
    } else if (this.clients.length === 2) {
      // Cancel bot timer
      if (this.botOfferTimer) {
        clearTimeout(this.botOfferTimer);
        this.botOfferTimer = undefined;
      }
      this.startMatch();
    }
  }

  async onLeave(client: Client, consented: boolean): Promise<void> {
    const meta = this.playerMeta.get(client.sessionId);
    console.log(`[match:${this.roomId}] ${client.sessionId} left (consented: ${consented})`);

    if (!consented && this.tickInterval) {
      // Offer reconnection window
      this.broadcast(ServerMsg.Error, { code: 'opponent_disconnected', message: 'Opponent disconnected — waiting for reconnect...' });
      try {
        await this.allowReconnection(client, RECONNECT_WINDOW_S);
        console.log(`[match:${this.roomId}] ${client.sessionId} reconnected`);
        return;
      } catch {
        // Reconnection failed — forfeit remaining rounds
        console.log(`[match:${this.roomId}] ${client.sessionId} forfeit after timeout`);
        if (meta) {
          this.broadcast(ServerMsg.MatchEnd, {
            winner: meta.playerIndex === 0 ? 1 : 0,
            scores: this.gameState?.round?.scores ?? [0, 0],
            forfeit: true,
          });
        }
      }
    }

    this.stopMatch();
  }

  onDispose(): void {
    this.stopMatch();
    console.log(`[match:${this.roomId}] disposed`);
  }

  // ----- Private methods -----

  private offerBotMatch(client: Client): void {
    client.send('bot_offer', { message: 'No opponent found. Start a bot match?', autoAcceptIn: 5 });
    // Auto-accept after 5 more seconds
    setTimeout(() => {
      if (this.clients.includes(client) && this.clients.length === 1) {
        this.addBot();
      }
    }, 5_000);

    this.onMessage('bot_accept', (c: Client) => {
      if (c.sessionId === client.sessionId) {
        this.addBot();
      }
    });
  }

  private addBot(): void {
    const botIdx: 0 | 1 = 1;
    this.botPlayerIndex = botIdx;
    this.botAI = new BotAI();
    this.playerMeta.set('__bot__', { username: 'Bot', playerIndex: botIdx, isBot: true });

    this.broadcast('bot_joined', { playerIndex: botIdx });
    this.startMatch();
  }

  private buildPlayerIds(): [string, string] {
    const entries = Array.from(this.playerMeta.entries())
      .sort((a, b) => a[1].playerIndex - b[1].playerIndex);
    return [
      entries[0]?.[1].username ?? 'Player1',
      entries[1]?.[1].username ?? 'Player2',
    ];
  }

  private startMatch(): void {
    const ids = this.buildPlayerIds();
    this.gameState = createInitialState(ids, this.map);
    this.serverTick = 0;

    this.broadcast(ServerMsg.RoundStart, { round: 1 });
    this.tickInterval = setInterval(() => this.tick(), 1000 / TICK_RATE);
  }

  private stopMatch(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = undefined;
    }
    if (this.botOfferTimer) {
      clearTimeout(this.botOfferTimer);
      this.botOfferTimer = undefined;
    }
  }

  private tick(): void {
    this.serverTick++;

    // Bot input
    if (this.botAI !== undefined && this.botPlayerIndex !== undefined) {
      this.inputs[this.botPlayerIndex] = this.botAI.generateInput(this.gameState, this.botPlayerIndex);
    }

    this.prevInputs = [{ ...this.inputs[0] }, { ...this.inputs[1] }];
    this.gameState = step(this.gameState, this.inputs, this.prevInputs, this.map);

    // Broadcast state with server tick for client reconciliation
    this.broadcast(ServerMsg.GameState, { state: this.gameState, tick: this.serverTick });

    if (this.gameState.matchPhase === MatchPhase.Ended) {
      const winner = this.gameState.matchWinner;
      const scores = this.gameState.round.scores;

      // Sign match result for on-chain recording (async — don't block broadcast)
      this.signAndBroadcastMatchEnd(winner, scores);

      this.stopMatch();

      // Dispose room after delay
      setTimeout(() => {
        this.disconnect();
      }, ROOM_DISPOSAL_DELAY_MS);
    }
  }

  private async signAndBroadcastMatchEnd(
    winner: number | null,
    scores: [number, number],
  ): Promise<void> {
    const playerIds = this.buildPlayerIds();
    const matchEndPayload: Record<string, unknown> = {
      winner,
      winnerName: winner !== null ? playerIds[winner] : null,
      scores,
      forfeit: false,
    };

    // Attempt to sign if both players have wallet addresses and there's a clear winner
    if (winner !== null) {
      const loser = winner === 0 ? 1 : 0;
      const winnerAddress = this.walletAddresses[winner];
      const loserAddress = this.walletAddresses[loser];

      if (winnerAddress && loserAddress) {
        try {
          const matchId = uuidv4();
          const attestation = await signMatchResult(
            matchId,
            winnerAddress,
            loserAddress,
            scores[winner],
            scores[loser],
          );

          matchEndPayload.attestation = {
            matchId,
            winner: winnerAddress,
            loser: loserAddress,
            winnerScore: scores[winner],
            loserScore: scores[loser],
            signatureHex: attestation.signatureHex,
          };

          console.log(`[match:${this.roomId}] Match signed — id:${matchId}`);
        } catch (err) {
          console.error(`[match:${this.roomId}] Failed to sign match result:`, err);
        }
      }
    }

    this.broadcast(ServerMsg.MatchEnd, matchEndPayload);
  }

  private handleInput(client: Client, payload: InputPayload): void {
    const meta = this.playerMeta.get(client.sessionId);
    if (!meta) return;

    // Validate
    if (!Number.isFinite(payload.aimAngle)) return;
    const idx = meta.playerIndex;

    this.inputs[idx] = {
      left: !!payload.left,
      right: !!payload.right,
      jump: !!payload.jump,
      shoot: !!payload.shoot,
      interact: !!payload.interact,
      aimAngle: Math.max(-Math.PI, Math.min(Math.PI, payload.aimAngle)),
    };
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  }
}

function defaultInput(): InputState {
  return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
}
