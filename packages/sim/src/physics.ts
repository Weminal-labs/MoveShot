import { PlayerState, InputState, AABB } from './types.js';
import {
  GRAVITY, TERMINAL_VELOCITY, RUN_ACCEL, RUN_DECEL, MAX_RUN_SPEED,
  JUMP_VELOCITY, DOUBLE_JUMP_VELOCITY, WALL_SLIDE_GRAVITY,
  WALL_JUMP_VX, WALL_JUMP_VY, PLAYER_W, PLAYER_H,
} from './constants.js';
import { MapData } from './map.js';

/** Returns the AABB for a player at their current position. */
export function playerAABB(p: PlayerState): AABB {
  return { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H };
}

/** True if two AABBs overlap (touching edges do not count as overlap). */
export function aabbOverlap(a: AABB, b: AABB): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/** Apply gravity and clamp to terminal velocity. */
export function applyGravity(p: PlayerState, wallSliding: boolean): void {
  const g = wallSliding ? WALL_SLIDE_GRAVITY : GRAVITY;
  p.vy += g;
  if (p.vy > TERMINAL_VELOCITY) p.vy = TERMINAL_VELOCITY;
}

/** Apply velocity to position. */
export function applyVelocity(p: PlayerState): void {
  p.x += p.vx;
  p.y += p.vy;
}

/**
 * Resolve AABB collisions between a player and all platforms.
 * Uses minimum penetration axis (MTV) — separates on the smallest overlap axis.
 * Updates grounded and wallContact flags.
 */
export function resolveCollisions(p: PlayerState, platforms: AABB[]): void {
  p.grounded = false;
  p.wallContact = 0;

  for (const plat of platforms) {
    const px = p.x, py = p.y;
    const pw = PLAYER_W, ph = PLAYER_H;

    // Check overlap
    const overlapX = Math.min(px + pw, plat.x + plat.w) - Math.max(px, plat.x);
    const overlapY = Math.min(py + ph, plat.y + plat.h) - Math.max(py, plat.y);

    if (overlapX <= 0 || overlapY <= 0) continue;

    if (overlapY < overlapX) {
      // Vertical separation (floor / ceiling)
      if (py + ph / 2 < plat.y + plat.h / 2) {
        // Player is above: floor landing
        p.y = plat.y - ph;
        if (p.vy > 0) {
          p.vy = 0;
          p.grounded = true;
          p.doubleJumpAvailable = true;
        }
      } else {
        // Player is below: ceiling bonk
        p.y = plat.y + plat.h;
        if (p.vy < 0) p.vy = 0;
      }
    } else {
      // Horizontal separation (wall)
      if (px + pw / 2 < plat.x + plat.w / 2) {
        // Player is to the left of the platform
        p.x = plat.x - pw;
        if (p.vx > 0) p.vx = 0;
        p.wallContact = 1; // right wall
      } else {
        // Player is to the right of the platform
        p.x = plat.x + plat.w;
        if (p.vx < 0) p.vx = 0;
        p.wallContact = -1; // left wall
      }
    }
  }
}

/**
 * Process character movement for one tick.
 * input / prevInput are edge-triggered for jump.
 */
export function processMovement(
  p: PlayerState,
  input: InputState,
  prevInput: InputState,
  platforms: AABB[],
  stomp: boolean,     // true if player is the attacker in an active stomp
  frozen: boolean,    // true during spawn freeze
): void {
  if (frozen) return;
  if (stomp) {
    // Attacker position is managed by stomp system — only weapon handling here
    return;
  }

  const wallSliding =
    !p.grounded &&
    p.wallContact !== 0 &&
    ((p.wallContact === 1 && input.right) || (p.wallContact === -1 && input.left));

  // Gravity
  applyGravity(p, wallSliding);

  // Horizontal movement
  if (input.left && !input.right) {
    p.vx = Math.max(p.vx - RUN_ACCEL, -MAX_RUN_SPEED);
    p.facing = -1;
  } else if (input.right && !input.left) {
    p.vx = Math.min(p.vx + RUN_ACCEL, MAX_RUN_SPEED);
    p.facing = 1;
  } else {
    // Decelerate toward zero
    if (p.vx > 0) p.vx = Math.max(0, p.vx - RUN_DECEL);
    else if (p.vx < 0) p.vx = Math.min(0, p.vx + RUN_DECEL);
  }

  // Jump: edge-triggered (fires only on transition unpressed→pressed)
  const jumpPressed = input.jump && !prevInput.jump;
  if (jumpPressed) {
    if (p.grounded) {
      p.vy = JUMP_VELOCITY;
      p.grounded = false;
    } else if (wallSliding) {
      // Wall jump
      p.vy = WALL_JUMP_VY;
      p.vx = p.wallContact === 1 ? -WALL_JUMP_VX : WALL_JUMP_VX;
      p.wallContact = 0;
    } else if (p.doubleJumpAvailable) {
      p.vy = DOUBLE_JUMP_VELOCITY;
      p.doubleJumpAvailable = false;
    }
  }

  // Apply velocity
  applyVelocity(p);

  // Resolve collisions
  resolveCollisions(p, platforms);

  // Update animation state
  if (!p.alive) {
    p.animState = 'death';
  } else if (wallSliding) {
    p.animState = 'wall-slide';
  } else if (!p.grounded) {
    p.animState = p.vy < 0 ? 'jump' : 'fall';
  } else if (Math.abs(p.vx) > 0.1) {
    p.animState = 'run';
  } else {
    p.animState = 'idle';
  }
}
