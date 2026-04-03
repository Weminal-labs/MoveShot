import { GameState, ProjectileState, PlayerState, WeaponType, AABB } from './types.js';
import { WEAPON_STATS, PLAYER_W, PLAYER_H, ARENA_W, ARENA_H } from './constants.js';
import { aabbOverlap } from './physics.js';

function projectileAABB(proj: ProjectileState): AABB {
  const stats = WEAPON_STATS[proj.weapon];
  const w = stats.hitboxW ?? 6;
  const h = 6;
  return { x: proj.x - w / 2, y: proj.y - h / 2, w, h };
}

function playerAABBBox(p: PlayerState): AABB {
  return { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H };
}

/**
 * Move all projectiles, handle collisions with players and platforms, apply damage.
 * Rocket splash is processed on destruction.
 */
export function updateProjectiles(state: GameState, platforms: AABB[]): void {
  const { players } = state;
  const toDestroy = new Set<number>();

  for (const proj of state.projectiles) {
    // Move
    proj.x += proj.vx;
    proj.y += proj.vy;

    // Decrement lifetime
    proj.lifetime--;
    if (proj.lifetime <= 0) {
      toDestroy.add(proj.id);
      if (proj.weapon === WeaponType.Rocket) {
        applySplash(proj, players, state.stomp);
      }
      continue;
    }

    // Out-of-bounds
    if (proj.x < 0 || proj.x > ARENA_W || proj.y < 0 || proj.y > ARENA_H + 100) {
      toDestroy.add(proj.id);
      if (proj.weapon === WeaponType.Rocket) {
        applySplash(proj, players, state.stomp);
      }
      continue;
    }

    // Platform collision
    const pBox = projectileAABB(proj);
    let hitPlatform = false;
    for (const plat of platforms) {
      if (aabbOverlap(pBox, plat)) {
        hitPlatform = true;
        break;
      }
    }
    if (hitPlatform) {
      toDestroy.add(proj.id);
      if (proj.weapon === WeaponType.Rocket) {
        applySplash(proj, players, state.stomp);
      }
      continue;
    }

    // Player collision
    for (const player of players) {
      if (!player.alive) continue;
      if (player.index === proj.ownerIndex && proj.weapon !== WeaponType.Rocket) continue;

      // Stomp invulnerability: both players in an active stomp ignore projectiles
      if (state.stomp) {
        const stompIndices = [state.stomp.attackerIndex, state.stomp.victimIndex];
        if (stompIndices.includes(player.index)) continue;
      }

      const playerBox = playerAABBBox(player);
      if (aabbOverlap(pBox, playerBox)) {
        const stats = WEAPON_STATS[proj.weapon];
        const damage =
          player.index === proj.ownerIndex && proj.weapon === WeaponType.Rocket
            ? (stats.selfSplashDamage ?? 15)
            : stats.damage;
        applyDamage(player, damage);
        toDestroy.add(proj.id);

        if (proj.weapon === WeaponType.Rocket) {
          applySplash(proj, players, state.stomp);
        }
        break;
      }
    }
  }

  state.projectiles = state.projectiles.filter((p) => !toDestroy.has(p.id));
}

function applySplash(
  proj: ProjectileState,
  players: [PlayerState, PlayerState],
  stomp: GameState['stomp'],
): void {
  const stats = WEAPON_STATS[WeaponType.Rocket];
  const radius = stats.splashRadius ?? 40;

  for (const player of players) {
    if (!player.alive) continue;
    if (stomp) {
      const stompIndices = [stomp.attackerIndex, stomp.victimIndex];
      if (stompIndices.includes(player.index)) continue;
    }

    const cx = player.x + PLAYER_W / 2;
    const cy = player.y + PLAYER_H / 2;
    const dist = Math.hypot(proj.x - cx, proj.y - cy);

    if (dist <= radius) {
      const isSelf = player.index === proj.ownerIndex;
      const splash = isSelf ? (stats.selfSplashDamage ?? 15) : (stats.splashDamage ?? 25);
      applyDamage(player, splash);
    }
  }
}

export function applyDamage(player: PlayerState, amount: number): void {
  if (!player.alive) return;
  player.hp = Math.max(0, player.hp - amount);
}
