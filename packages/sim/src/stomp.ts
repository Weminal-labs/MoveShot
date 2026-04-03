import { GameState, PlayerState, StompState } from './types.js';
import {
  PLAYER_W, PLAYER_H,
  STOMP_FEET_H, STOMP_HEAD_H, STOMP_DAMAGE_INTERVAL,
  STOMP_MAX_DAMAGE, STOMP_ESCAPE_PER_PRESS, STOMP_ESCAPE_DECAY,
  STOMP_ESCAPE_THRESHOLD, STOMP_ESCAPE_ATTACKER_VY, STOMP_ESCAPE_VICTIM_VX,
  STOMP_IMMUNITY_TICKS,
} from './constants.js';
import { InputState } from './types.js';

/** Try to initiate a stomp if conditions are met. */
export function checkStompInitiation(
  attacker: PlayerState,
  victim: PlayerState,
): boolean {
  if (!attacker.alive || !victim.alive) return false;
  if (victim.stompImmunity > 0) return false;
  if (attacker.vy <= 0) return false; // must be falling

  // Attacker feet bottom 4px
  const feetTop = attacker.y + PLAYER_H - STOMP_FEET_H;
  const feetBottom = attacker.y + PLAYER_H;
  const feetLeft = attacker.x;
  const feetRight = attacker.x + PLAYER_W;

  // Victim head top 8px
  const headTop = victim.y;
  const headBottom = victim.y + STOMP_HEAD_H;
  const headLeft = victim.x;
  const headRight = victim.x + PLAYER_W;

  const xOverlap = feetLeft < headRight && feetRight > headLeft;
  const yOverlap = feetTop < headBottom && feetBottom > headTop;

  return xOverlap && yOverlap;
}

/**
 * Update an active stomp for one tick.
 * Mutates state.stomp, attacker, victim.
 */
export function updateStomp(
  state: GameState,
  attackerInput: InputState,
  prevAttackerInput: InputState,
  victimInput: InputState,
  prevVictimInput: InputState,
): void {
  const stomp = state.stomp!;
  const attacker = state.players[stomp.attackerIndex]!;
  const victim = state.players[stomp.victimIndex]!;

  if (!attacker.alive || !victim.alive) {
    state.stomp = null;
    return;
  }

  // Lock attacker on top of victim's head
  attacker.x = victim.x;
  attacker.y = victim.y - PLAYER_H;
  attacker.vx = 0;
  attacker.vy = 0;

  // Deal damage every STOMP_DAMAGE_INTERVAL ticks
  const tick = state.round.tick;
  if (tick % STOMP_DAMAGE_INTERVAL === 0 && stomp.damage < STOMP_MAX_DAMAGE) {
    victim.hp = Math.max(0, victim.hp - 1);
    stomp.damage += 1;
  }

  // Victim auto-run is handled externally (step.ts seeds PRNG for direction)

  // Escape detection: alternating LEFT/RIGHT presses
  const leftEdge = victimInput.left && !prevVictimInput.left;
  const rightEdge = victimInput.right && !prevVictimInput.right;

  if (leftEdge && stomp.prevEscapeLeft === false) {
    stomp.escapeMeter = Math.min(STOMP_ESCAPE_THRESHOLD, stomp.escapeMeter + STOMP_ESCAPE_PER_PRESS);
    stomp.prevEscapeLeft = true;
    stomp.prevEscapeRight = false;
  } else if (rightEdge && stomp.prevEscapeRight === false) {
    stomp.escapeMeter = Math.min(STOMP_ESCAPE_THRESHOLD, stomp.escapeMeter + STOMP_ESCAPE_PER_PRESS);
    stomp.prevEscapeRight = true;
    stomp.prevEscapeLeft = false;
  }

  // Decay escape meter
  stomp.escapeMeter = Math.max(0, stomp.escapeMeter - STOMP_ESCAPE_DECAY);

  // Check escape
  if (stomp.escapeMeter >= STOMP_ESCAPE_THRESHOLD || stomp.damage >= STOMP_MAX_DAMAGE) {
    // Escape: push apart
    attacker.vy = STOMP_ESCAPE_ATTACKER_VY;
    attacker.vx = 0;

    const victimDir = attacker.x < victim.x ? 1 : -1;
    victim.vx = victimDir * STOMP_ESCAPE_VICTIM_VX;

    victim.stompImmunity = STOMP_IMMUNITY_TICKS;
    state.stomp = null;
  }

  // Update attacker animation
  attacker.animState = 'stomp';
}
