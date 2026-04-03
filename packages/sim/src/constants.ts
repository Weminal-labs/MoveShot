import { WeaponType } from './types.js';

// -- Tick rate --
export const TICK_RATE = 60;

// -- Player dimensions --
export const PLAYER_W = 24;
export const PLAYER_H = 32;

// -- Physics --
export const GRAVITY = 0.6;
export const TERMINAL_VELOCITY = 12.0;
export const RUN_ACCEL = 0.8;
export const RUN_DECEL = 0.6;
export const MAX_RUN_SPEED = 4.0;
export const JUMP_VELOCITY = -10.5;
export const DOUBLE_JUMP_VELOCITY = -10.5;
export const WALL_SLIDE_GRAVITY = 0.2;
export const WALL_JUMP_VX = 6.0;
export const WALL_JUMP_VY = -10.5;

// -- HP --
export const MAX_HP = 100;

// -- Weapon stats --
export interface WeaponStats {
  damage: number;
  cooldown: number;      // ticks
  projectileSpeed: number;
  lifetime: number;      // ticks
  pellets?: number;      // shotgun only
  spreadDeg?: number;    // shotgun spread in degrees
  splashRadius?: number; // rocket only
  splashDamage?: number; // rocket only
  selfSplashDamage?: number;
  spreadRad?: number;    // SMG random spread in radians
  hitboxW?: number;      // sniper narrow hitbox
}

export const WEAPON_STATS: Record<WeaponType, WeaponStats> = {
  [WeaponType.Pistol]: {
    damage: 15,
    cooldown: 10,
    projectileSpeed: 12.0,
    lifetime: 90,
    hitboxW: 6,
  },
  [WeaponType.Shotgun]: {
    damage: 10,    // per pellet; 6 pellets = 60 max
    cooldown: 20,
    projectileSpeed: 10.0,
    lifetime: 45,
    pellets: 6,
    spreadDeg: 30,
    hitboxW: 5,
  },
  [WeaponType.Sniper]: {
    damage: 80,
    cooldown: 60,
    projectileSpeed: 20.0,
    lifetime: 120,
    hitboxW: 2,
  },
  [WeaponType.Rocket]: {
    damage: 50,
    cooldown: 25,
    projectileSpeed: 8.0,
    lifetime: 120,
    splashRadius: 40,
    splashDamage: 25,
    selfSplashDamage: 15,
    hitboxW: 8,
  },
  [WeaponType.SMG]: {
    damage: 10,
    cooldown: 5,
    projectileSpeed: 11.0,
    lifetime: 60,
    spreadRad: (3 * Math.PI) / 180, // +-3 degrees
    hitboxW: 5,
  },
};

// -- Weapon pickup system --
export const WEAPON_ROTATION: WeaponType[] = [
  WeaponType.Shotgun,
  WeaponType.Sniper,
  WeaponType.Rocket,
  WeaponType.SMG,
  WeaponType.Pistol,
];
export const PICKUP_RESPAWN_TICKS = 300;
export const PICKUP_W = 20;
export const PICKUP_H = 20;

// -- Arena --
export const ARENA_W = 800;
export const ARENA_H = 600;
export const ARENA_SHRINK_START_TICK = 1200;  // 20 seconds
export const ARENA_SHRINK_SPEED = 0.5;        // px/tick
export const ARENA_MIN_GAP = 100;             // minimum px between kill walls
export const KILL_WALL_DAMAGE = 5;            // per tick
export const OUT_OF_BOUNDS_DAMAGE = 10;       // per tick

// -- Round / match --
export const SPAWN_FREEZE_TICKS = 60;
export const ROUND_TIME_TICKS = 1800;         // 30 seconds
export const INTERMISSION_TICKS = 120;        // 2 seconds
export const COUNTDOWN_TICKS = 180;           // 3 seconds
export const DEATH_LINGER_TICKS = 30;
export const ROUNDS_TO_WIN = 2;

// -- Stomp --
export const STOMP_DAMAGE_INTERVAL = 2;       // 1 dmg every 2 ticks
export const STOMP_MAX_DAMAGE = 50;
export const STOMP_ESCAPE_PER_PRESS = 17;
export const STOMP_ESCAPE_DECAY = 1;          // per tick
export const STOMP_ESCAPE_THRESHOLD = 100;
export const STOMP_ESCAPE_ATTACKER_VY = -8.0;
export const STOMP_ESCAPE_VICTIM_VX = 6.0;
export const STOMP_IMMUNITY_TICKS = 90;
// Stomp detection: attacker feet (bottom 4px) overlaps victim head (top 8px)
export const STOMP_FEET_H = 4;
export const STOMP_HEAD_H = 8;

// -- PRNG seed (Mulberry32) --
export const DEFAULT_PRNG_SEED = 0xdeadbeef;
