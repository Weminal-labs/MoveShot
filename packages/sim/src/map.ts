import { AABB, WeaponPickupState, WeaponType } from './types.js';
import { ARENA_W, ARENA_H, WEAPON_ROTATION } from './constants.js';

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface WeaponSpawnPoint {
  x: number;
  y: number;
  rotationIndex: number;
}

export interface MapData {
  platforms: AABB[];
  spawnPoints: [SpawnPoint, SpawnPoint];
  weaponSpawns: WeaponSpawnPoint[];
  arenaLeft: number;
  arenaRight: number;
  arenaTop: number;
  arenaBottom: number;
}

/**
 * Default arena layout — single map for MVP.
 * Coordinate system: (0,0) = top-left, Y increases downward.
 */
export function createDefaultMap(): MapData {
  return {
    arenaLeft: 0,
    arenaRight: ARENA_W,
    arenaTop: 0,
    arenaBottom: ARENA_H,

    // Floor + walls + platforms
    platforms: [
      // Ground floor
      { x: 0, y: 560, w: ARENA_W, h: 40 },

      // Left elevated platform
      { x: 60, y: 420, w: 160, h: 20 },

      // Right elevated platform
      { x: 580, y: 420, w: 160, h: 20 },

      // Centre mid platform
      { x: 310, y: 320, w: 180, h: 20 },

      // Left high platform
      { x: 100, y: 240, w: 130, h: 20 },

      // Right high platform
      { x: 570, y: 240, w: 130, h: 20 },

      // Centre top platform
      { x: 330, y: 160, w: 140, h: 20 },

      // Thin left ledge
      { x: 0, y: 340, w: 80, h: 16 },

      // Thin right ledge
      { x: 720, y: 340, w: 80, h: 16 },
    ],

    spawnPoints: [
      { x: 160, y: 528 },  // player 0: left side of ground
      { x: 640, y: 528 },  // player 1: right side of ground
    ],

    weaponSpawns: [
      { x: 120, y: 395, rotationIndex: 0 },  // left platform — starts as Shotgun
      { x: 620, y: 395, rotationIndex: 1 },  // right platform — starts as Sniper
      { x: 390, y: 295, rotationIndex: 2 },  // centre mid — starts as Rocket
      { x: 155, y: 215, rotationIndex: 3 },  // left high — starts as SMG
      { x: 395, y: 135, rotationIndex: 4 },  // centre top — starts as Pistol pickup
    ],
  };
}

/** Build initial weapon pickup states from a map. */
export function createInitialPickups(map: MapData): WeaponPickupState[] {
  return map.weaponSpawns.map((spawn, i) => ({
    id: i,
    x: spawn.x,
    y: spawn.y,
    weapon: WEAPON_ROTATION[spawn.rotationIndex % WEAPON_ROTATION.length] as WeaponType,
    respawnTimer: 0,
    rotationIndex: spawn.rotationIndex,
  }));
}
