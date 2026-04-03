// All canonical game state types shared between client and server.

export enum WeaponType {
  Pistol = 'pistol',
  Shotgun = 'shotgun',
  Sniper = 'sniper',
  Rocket = 'rocket',
  SMG = 'smg',
}

export enum RoundPhase {
  Spawn = 'spawn',     // 60-tick movement freeze at round start
  Fight = 'fight',     // Normal gameplay
  Shrink = 'shrink',   // Arena walls closing
  Ended = 'ended',     // Round over, freeze frame
}

export enum MatchPhase {
  Lobby = 'lobby',
  Countdown = 'countdown',   // 3-second pre-match countdown
  Playing = 'playing',
  Intermission = 'intermission',  // 2-second between rounds
  Ended = 'ended',
}

export interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  shoot: boolean;
  interact: boolean;
  aimAngle: number; // radians
}

export interface StompState {
  active: boolean;
  attackerIndex: number;
  victimIndex: number;
  damage: number;         // total damage dealt this stomp session
  escapeMeter: number;    // 0–100
  prevEscapeLeft: boolean;
  prevEscapeRight: boolean;
}

export interface PlayerState {
  id: string;
  index: number;          // 0 or 1
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;         // 1 = right, -1 = left
  hp: number;
  alive: boolean;
  grounded: boolean;
  wallContact: 0 | -1 | 1; // 0=none, -1=left wall, 1=right wall
  doubleJumpAvailable: boolean;
  weapon: WeaponType;
  weaponCooldown: number;  // ticks remaining
  stompImmunity: number;   // ticks remaining
  deathLingerTimer: number;
  aimAngle: number; // radians, updated from input each tick
  // Animation state (for client rendering)
  animState: 'idle' | 'run' | 'jump' | 'fall' | 'wall-slide' | 'shoot' | 'stomp' | 'death';
}

export interface ProjectileState {
  id: number;
  ownerIndex: number;
  weapon: WeaponType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifetime: number;   // ticks remaining
  isSplash?: boolean; // internal flag for rocket splash zone
}

export interface WeaponPickupState {
  id: number;
  x: number;
  y: number;
  weapon: WeaponType;
  respawnTimer: number;  // 0 = active, >0 = waiting to respawn
  rotationIndex: number; // index into WEAPON_ROTATION
}

export interface ArenaState {
  leftWall: number;   // x coordinate of left kill wall
  rightWall: number;  // x coordinate of right kill wall
  shrinkActive: boolean;
}

export interface RoundState {
  roundNumber: number;  // 1, 2, or 3
  phase: RoundPhase;
  tick: number;         // ticks elapsed this round
  winner: number | null;  // player index or null
  isDraw: boolean;
  scores: [number, number]; // round wins per player
}

export interface GameState {
  matchPhase: MatchPhase;
  matchTick: number;       // total ticks since match start
  countdownTick: number;   // for pre-match countdown (180 ticks = 3s)
  intermissionTick: number;
  round: RoundState;
  players: [PlayerState, PlayerState];
  projectiles: ProjectileState[];
  pickups: WeaponPickupState[];
  arena: ArenaState;
  prngState: number;       // Mulberry32 state
  nextProjectileId: number;
  stomp: StompState | null;
  matchWinner: number | null; // player index
}
