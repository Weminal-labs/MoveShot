import { PlayerState, ProjectileState, WeaponPickupState, WeaponType, GameState } from './types.js';
import {
  WEAPON_STATS, PICKUP_W, PICKUP_H, PICKUP_RESPAWN_TICKS,
  WEAPON_ROTATION, PLAYER_W, PLAYER_H,
} from './constants.js';
import { prngNext } from './prng.js';
import { aabbOverlap } from './physics.js';

/** Fire weapon for a player. Returns new projectile(s) and updated prng state. */
export function fireWeapon(
  player: PlayerState,
  nextId: number,
  prngState: number,
): { projectiles: ProjectileState[]; nextId: number; prngState: number } {
  if (player.weaponCooldown > 0 || !player.alive) {
    return { projectiles: [], nextId, prngState };
  }

  const stats = WEAPON_STATS[player.weapon];
  const muzzleX = player.x + PLAYER_W / 2;
  const muzzleY = player.y + PLAYER_H / 2;
  const angle = player.aimAngle ?? 0;
  const results: ProjectileState[] = [];

  if (player.weapon === WeaponType.Shotgun) {
    const spreadRad = ((stats.spreadDeg ?? 30) * Math.PI) / 180;
    const pellets = stats.pellets ?? 6;
    for (let i = 0; i < pellets; i++) {
      let rand: number;
      [rand, prngState] = prngNext(prngState);
      // Spread evenly across cone, jitter with PRNG
      const baseAngle = angle - spreadRad / 2 + (spreadRad / (pellets - 1)) * i;
      const jitter = (rand - 0.5) * (spreadRad / pellets);
      const a = baseAngle + jitter;
      results.push({
        id: nextId++,
        ownerIndex: player.index,
        weapon: player.weapon,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(a) * stats.projectileSpeed,
        vy: Math.sin(a) * stats.projectileSpeed,
        lifetime: stats.lifetime,
      });
    }
  } else if (player.weapon === WeaponType.SMG) {
    let rand: number;
    [rand, prngState] = prngNext(prngState);
    const spread = stats.spreadRad ?? 0;
    const a = angle + (rand - 0.5) * 2 * spread;
    results.push({
      id: nextId++,
      ownerIndex: player.index,
      weapon: player.weapon,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(a) * stats.projectileSpeed,
      vy: Math.sin(a) * stats.projectileSpeed,
      lifetime: stats.lifetime,
    });
  } else {
    // Pistol, Sniper, Rocket — single projectile
    results.push({
      id: nextId++,
      ownerIndex: player.index,
      weapon: player.weapon,
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(angle) * stats.projectileSpeed,
      vy: Math.sin(angle) * stats.projectileSpeed,
      lifetime: stats.lifetime,
    });
  }

  return { projectiles: results, nextId, prngState };
}

/** Check if a player's AABB overlaps a pickup. Returns pickup index or -1. */
function pickupAABB(p: WeaponPickupState) {
  return { x: p.x - PICKUP_W / 2, y: p.y - PICKUP_H / 2, w: PICKUP_W, h: PICKUP_H };
}

/**
 * Process weapon pickups for all players.
 * Mutates pickups and player weapons.
 * Returns updated prng (not used here but kept for API consistency).
 */
export function updatePickups(state: GameState): void {
  const { players, pickups } = state;

  // Decrement respawn timers
  for (const pickup of pickups) {
    if (pickup.respawnTimer > 0) {
      pickup.respawnTimer--;
      if (pickup.respawnTimer === 0) {
        // Advance rotation
        pickup.rotationIndex = (pickup.rotationIndex + 1) % WEAPON_ROTATION.length;
        pickup.weapon = WEAPON_ROTATION[pickup.rotationIndex] as WeaponType;
      }
    }
  }

  // Check pickups against arena shrink — destroy pickups outside arena walls
  for (const pickup of pickups) {
    if (pickup.respawnTimer === 0) {
      if (pickup.x < state.arena.leftWall || pickup.x > state.arena.rightWall) {
        // Schedule respawn but don't grant to anyone
        pickup.respawnTimer = PICKUP_RESPAWN_TICKS;
      }
    }
  }

  // Check player–pickup collisions
  for (const pickup of pickups) {
    if (pickup.respawnTimer > 0) continue;

    const pAABB = pickupAABB(pickup);
    let pickedBy = -1;

    for (const player of players) {
      if (!player.alive) continue;
      const playerBox = { x: player.x, y: player.y, w: PLAYER_W, h: PLAYER_H };
      if (aabbOverlap(playerBox, pAABB)) {
        // Deterministic tie-break: lower index wins
        if (pickedBy === -1 || player.index < pickedBy) {
          pickedBy = player.index;
        }
      }
    }

    if (pickedBy !== -1) {
      players[pickedBy]!.weapon = pickup.weapon;
      players[pickedBy]!.weaponCooldown = 0;
      pickup.respawnTimer = PICKUP_RESPAWN_TICKS;
    }
  }
}
