import { GameState, InputState, PlayerState, PLAYER_W, PLAYER_H } from '@arena/sim';

const REACTION_DELAY_TICKS = 10;

interface BotMemory {
  targetX: number;
  targetY: number;
  delayBuffer: InputState[];
}

/** Server-side bot that generates InputState each tick. Beatable — 10-tick reaction delay. */
export class BotAI {
  private memory: BotMemory = {
    targetX: 0,
    targetY: 0,
    delayBuffer: [],
  };

  /**
   * Generate the bot's input for this tick.
   * BotIndex = index of the bot player in state.players.
   */
  generateInput(state: GameState, botIndex: 0 | 1): InputState {
    const desired = this.computeDesiredInput(state, botIndex);

    // Push desired to delay buffer (10-tick reaction delay)
    this.memory.delayBuffer.push(desired);
    if (this.memory.delayBuffer.length > REACTION_DELAY_TICKS) {
      return this.memory.delayBuffer.shift()!;
    }

    // During warm-up, return idle
    return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
  }

  private computeDesiredInput(state: GameState, botIndex: 0 | 1): InputState {
    const bot = state.players[botIndex];
    const target = state.players[botIndex === 0 ? 1 : 0];

    if (!bot || !target || !bot.alive || !target.alive) {
      return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
    }

    const botCX = bot.x + PLAYER_W / 2;
    const botCY = bot.y + PLAYER_H / 2;
    const targetCX = target.x + PLAYER_W / 2;
    const targetCY = target.y + PLAYER_H / 2;

    const dx = targetCX - botCX;
    const dy = targetCY - botCY;
    const dist = Math.hypot(dx, dy);

    // Aim toward target
    const aimAngle = Math.atan2(dy, dx);

    // Move toward target horizontally, prefer to stay ~150px away
    const idealDist = 150;
    let left = false;
    let right = false;

    if (dist > idealDist + 20) {
      // Close in
      left = dx < 0;
      right = dx > 0;
    } else if (dist < idealDist - 40) {
      // Back off
      left = dx > 0;
      right = dx < 0;
    }

    // Jump: when target is significantly above, or bot is not grounded and was moving up
    const jump = bot.grounded && targetCY < botCY - 80;

    // Shoot when target is in a 60-degree cone ahead
    const angleTolerance = Math.PI / 3;
    const facingAngle = bot.facing === 1 ? 0 : Math.PI;
    const angleDiff = Math.abs(
      ((aimAngle - facingAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI,
    );
    const shoot = dist < 400 && angleDiff < angleTolerance;

    return { left, right, jump, shoot, interact: false, aimAngle };
  }
}
