import { PlayerState } from '@arena/sim';

/** Two-frame interpolation buffer for opponent position smoothing. */
export class OpponentInterpolation {
  private prev: PlayerState | null = null;
  private curr: PlayerState | null = null;
  private lastUpdateTime = 0;
  private readonly targetFrameMs: number;

  constructor(tickRateHz = 60) {
    this.targetFrameMs = 1000 / tickRateHz;
  }

  push(player: PlayerState): void {
    this.prev = this.curr;
    this.curr = { ...player };
    this.lastUpdateTime = performance.now();
  }

  /**
   * Get interpolated position. Returns the most recent state if no previous.
   */
  getInterpolated(): PlayerState | null {
    if (!this.curr) return null;
    if (!this.prev) return this.curr;

    const t = Math.min(1, (performance.now() - this.lastUpdateTime) / this.targetFrameMs);
    return {
      ...this.curr,
      x: lerp(this.prev.x, this.curr.x, t),
      y: lerp(this.prev.y, this.curr.y, t),
    };
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
