import { Room, Client } from 'colyseus';
import {
  GameState, InputState, step, createInitialState, createDefaultMap, MatchPhase, TICK_RATE,
} from '@arena/sim';
import { ClientMsg, InputPayload, ServerMsg } from '../protocol.js';

export class MatchRoom extends Room {
  maxClients = 2;

  private gameState!: GameState;
  private map = createDefaultMap();
  private inputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private prevInputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private playerIndices = new Map<string, 0 | 1>();
  private tickInterval?: ReturnType<typeof setInterval>;

  onCreate(): void {
    this.setMetadata({ name: 'Match' });

    this.onMessage(ClientMsg.Input, (client: Client, payload: InputPayload) => {
      const idx = this.playerIndices.get(client.sessionId);
      if (idx === undefined) return;
      this.inputs[idx] = {
        left: payload.left,
        right: payload.right,
        jump: payload.jump,
        shoot: payload.shoot,
        interact: payload.interact,
        aimAngle: Math.max(-Math.PI, Math.min(Math.PI, payload.aimAngle)),
      };
    });

    this.onMessage(ClientMsg.Ready, (client: Client) => {
      console.log(`[match] ${client.sessionId} ready`);
      if (this.clients.length === 2) {
        this.startMatch();
      }
    });
  }

  onJoin(client: Client): void {
    const idx = this.clients.length === 1 ? 0 : 1;
    this.playerIndices.set(client.sessionId, idx as 0 | 1);
    console.log(`[match] ${client.sessionId} joined as player ${idx}`);

    // Send player index to client
    client.send('welcome', { playerIndex: idx });
  }

  onLeave(client: Client, consented: boolean): void {
    const idx = this.playerIndices.get(client.sessionId);
    console.log(`[match] ${client.sessionId} (P${idx}) left. Consented: ${consented}`);
    this.stopMatch();
  }

  onDispose(): void {
    this.stopMatch();
  }

  private startMatch(): void {
    const ids = Array.from(this.playerIndices.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([sessionId]) => sessionId);

    this.gameState = createInitialState([ids[0] ?? 'P0', ids[1] ?? 'P1'], this.map);

    this.tickInterval = setInterval(() => this.tick(), 1000 / TICK_RATE);
  }

  private stopMatch(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = undefined;
    }
  }

  private tick(): void {
    this.prevInputs = [{ ...this.inputs[0] }, { ...this.inputs[1] }];
    this.gameState = step(this.gameState, this.inputs, this.prevInputs, this.map);

    // Broadcast state snapshot
    this.broadcast(ServerMsg.GameState, this.gameState);

    if (this.gameState.matchPhase === MatchPhase.Ended) {
      this.broadcast(ServerMsg.MatchEnd, {
        winner: this.gameState.matchWinner,
        scores: this.gameState.round.scores,
      });
      this.stopMatch();
    }
  }
}

function defaultInput(): InputState {
  return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
}
