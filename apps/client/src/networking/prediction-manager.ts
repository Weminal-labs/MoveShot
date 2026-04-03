import {
  GameState, InputState, step, createDefaultMap,
} from '@arena/sim';
import { MapData } from '@arena/sim';

const INPUT_BUFFER_SIZE = 128;
const MAX_PREDICTION_TICKS_AHEAD = 10;
const SNAP_THRESHOLD = 2;       // px — just snap
const BLEND_THRESHOLD = 15;     // px — lerp if between snap and this
const BLEND_FACTOR = 0.3;

interface BufferedInput {
  tick: number;
  input: InputState;
  prevInput: InputState;
}

/**
 * Client-side prediction with server reconciliation.
 *
 * Usage:
 *   pm.init(initialState, localPlayerIndex);
 *   // Each local frame:
 *   pm.predict(input, prevInput) → GameState (for rendering)
 *   // When server state arrives:
 *   pm.reconcile(serverState, serverTick) → GameState (reconciled)
 */
export class PredictionManager {
  private localState!: GameState;
  private localTick = 0;
  private localPlayerIndex: 0 | 1 = 0;
  private inputBuffer: BufferedInput[] = [];
  private lastRemoteInput: InputState = defaultInput();
  private map: MapData;

  // Display positions (smoothed)
  private displayX = 0;
  private displayY = 0;

  constructor(map?: MapData) {
    this.map = map ?? createDefaultMap();
  }

  init(initialState: GameState, localPlayerIndex: 0 | 1): void {
    this.localState = structuredClone(initialState);
    this.localPlayerIndex = localPlayerIndex;
    this.localTick = 0;
    this.inputBuffer = [];
    const p = initialState.players[localPlayerIndex];
    if (p) {
      this.displayX = p.x;
      this.displayY = p.y;
    }
  }

  /**
   * Run one local prediction tick.
   * Returns the predicted GameState (mutated in place for performance).
   */
  predict(input: InputState, prevInput: InputState): GameState {
    // Buffer input for reconciliation
    this.inputBuffer.push({ tick: this.localTick, input: { ...input }, prevInput: { ...prevInput } });
    if (this.inputBuffer.length > INPUT_BUFFER_SIZE) this.inputBuffer.shift();

    // Build inputs array: local player uses real input, remote uses last known
    const inputs = this.buildInputs(input);
    const prevInputs = this.buildInputs(prevInput);

    this.localState = step(this.localState, inputs, prevInputs, this.map);
    this.localTick++;

    return this.localState;
  }

  /**
   * Reconcile local prediction against authoritative server state.
   * Replays buffered inputs from serverTick onward.
   * Returns the reconciled GameState.
   */
  reconcile(serverState: GameState, serverTick: number): GameState {
    // Extract last remote input from server state (for opponent prediction replay)
    const remoteIdx = this.localPlayerIndex === 0 ? 1 : 0;
    const remotePlayer = serverState.players[remoteIdx];
    void remotePlayer; // used implicitly via lastRemoteInput

    // Find inputs after the server tick
    const replayInputs = this.inputBuffer.filter((b) => b.tick >= serverTick);

    // Snap to server state and replay
    this.localState = structuredClone(serverState);
    this.localTick = serverTick;

    for (const buffered of replayInputs) {
      const inputs = this.buildInputs(buffered.input);
      const prevInputs = this.buildInputs(buffered.prevInput);
      this.localState = step(this.localState, inputs, prevInputs, this.map);
      this.localTick++;
    }

    // Position correction smoothing for local player
    const localPlayer = this.localState.players[this.localPlayerIndex];
    if (localPlayer) {
      const dx = localPlayer.x - this.displayX;
      const dy = localPlayer.y - this.displayY;
      const dist = Math.hypot(dx, dy);

      if (dist < SNAP_THRESHOLD) {
        // Imperceptible — snap
        this.displayX = localPlayer.x;
        this.displayY = localPlayer.y;
      } else if (dist > BLEND_THRESHOLD) {
        // Large desync — hard snap
        this.displayX = localPlayer.x;
        this.displayY = localPlayer.y;
      } else {
        // Smooth blend
        this.displayX += dx * BLEND_FACTOR;
        this.displayY += dy * BLEND_FACTOR;
      }
    }

    return this.localState;
  }

  setLastRemoteInput(input: InputState): void {
    this.lastRemoteInput = input;
  }

  /** Smoothed display position for the local player. */
  get smoothedPosition(): { x: number; y: number } {
    return { x: this.displayX, y: this.displayY };
  }

  get currentTick(): number {
    return this.localTick;
  }

  get state(): GameState {
    return this.localState;
  }

  get ticksAheadOfServer(): number {
    return 0; // tracked externally via serverTick vs localTick
  }

  private buildInputs(localInput: InputState): [InputState, InputState] {
    if (this.localPlayerIndex === 0) {
      return [localInput, this.lastRemoteInput];
    }
    return [this.lastRemoteInput, localInput];
  }
}

function defaultInput(): InputState {
  return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
}

void MAX_PREDICTION_TICKS_AHEAD; // used by callers to cap prediction
