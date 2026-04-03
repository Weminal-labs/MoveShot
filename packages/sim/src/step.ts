import { GameState, InputState, MatchPhase, PlayerState, RoundPhase, WeaponType } from './types.js';
import {
  MAX_HP, SPAWN_FREEZE_TICKS, ROUND_TIME_TICKS, ARENA_SHRINK_START_TICK,
  ARENA_SHRINK_SPEED, ARENA_MIN_GAP, KILL_WALL_DAMAGE, OUT_OF_BOUNDS_DAMAGE,
  COUNTDOWN_TICKS, INTERMISSION_TICKS, ROUNDS_TO_WIN, DEATH_LINGER_TICKS,
  ARENA_W, ARENA_H,
} from './constants.js';
import { MapData, createDefaultMap, createInitialPickups } from './map.js';
import { processMovement } from './physics.js';
import { fireWeapon, updatePickups } from './weapons.js';
import { updateProjectiles, applyDamage } from './projectiles.js';
import { checkStompInitiation, updateStomp } from './stomp.js';
import { prngNext } from './prng.js';
import { DEFAULT_PRNG_SEED } from './constants.js';

export { createDefaultMap };

/** Create a fresh GameState for a new match. */
export function createInitialState(
  playerIds: [string, string],
  map?: MapData,
): GameState {
  const m = map ?? createDefaultMap();
  const [spawn0, spawn1] = m.spawnPoints;

  return {
    matchPhase: MatchPhase.Countdown,
    matchTick: 0,
    countdownTick: COUNTDOWN_TICKS,
    intermissionTick: 0,
    round: {
      roundNumber: 1,
      phase: RoundPhase.Spawn,
      tick: 0,
      winner: null,
      isDraw: false,
      scores: [0, 0],
    },
    players: [
      makePlayer(playerIds[0]!, 0, spawn0!.x, spawn0!.y),
      makePlayer(playerIds[1]!, 1, spawn1!.x, spawn1!.y),
    ],
    projectiles: [],
    pickups: createInitialPickups(m),
    arena: {
      leftWall: 0,
      rightWall: ARENA_W,
      shrinkActive: false,
    },
    prngState: DEFAULT_PRNG_SEED,
    nextProjectileId: 0,
    stomp: null,
    matchWinner: null,
  };
}

function makePlayer(id: string, index: 0 | 1, x: number, y: number) {
  return {
    id,
    index,
    x,
    y: y - 32, // spawn above platform surface
    vx: 0,
    vy: 0,
    facing: (index === 0 ? 1 : -1) as 1 | -1,
    hp: MAX_HP,
    alive: true,
    grounded: false,
    wallContact: 0 as 0,
    doubleJumpAvailable: false,
    weapon: WeaponType.Pistol,
    weaponCooldown: 0,
    stompImmunity: 0,
    deathLingerTimer: 0,
    animState: 'idle' as const,
    aimAngle: index === 0 ? 0 : Math.PI,
  };
}

/**
 * Advance the game state by one tick.
 * Pure-ish function — mutates state in place for performance.
 * inputs / prevInputs indexed by player index.
 */
export function step(
  state: GameState,
  inputs: [InputState, InputState],
  prevInputs: [InputState, InputState],
  map?: MapData,
): GameState {
  const m = map ?? createDefaultMap();

  // -- Match phase: countdown before first round --
  if (state.matchPhase === MatchPhase.Countdown) {
    state.countdownTick--;
    if (state.countdownTick <= 0) {
      state.matchPhase = MatchPhase.Playing;
      state.round.phase = RoundPhase.Spawn;
      state.round.tick = 0;
    }
    state.matchTick++;
    return state;
  }

  // -- Match ended --
  if (state.matchPhase === MatchPhase.Ended) {
    state.matchTick++;
    return state;
  }

  // -- Intermission between rounds --
  if (state.matchPhase === MatchPhase.Intermission) {
    state.intermissionTick--;
    if (state.intermissionTick <= 0) {
      startNextRound(state, m);
    }
    state.matchTick++;
    return state;
  }

  // -- Playing --
  const round = state.round;
  const [p0, p1] = state.players;

  // Tick counters
  round.tick++;
  state.matchTick++;

  // Determine frozen (spawn freeze or round ended)
  const frozen = round.phase === RoundPhase.Spawn && round.tick <= SPAWN_FREEZE_TICKS;

  // Stomp immunity countdown
  for (const p of state.players) {
    if (p.stompImmunity > 0) p.stompImmunity--;
    if (p.weaponCooldown > 0) p.weaponCooldown--;
    if (!p.alive && p.deathLingerTimer > 0) p.deathLingerTimer--;
  }

  // -- Stomp update --
  if (state.stomp) {
    updateStomp(
      state,
      inputs[state.stomp.attackerIndex]!,
      prevInputs[state.stomp.attackerIndex]!,
      inputs[state.stomp.victimIndex]!,
      prevInputs[state.stomp.victimIndex]!,
    );
  }

  // -- Movement --
  if (!frozen && round.phase !== RoundPhase.Ended) {
    for (const p of state.players) {
      if (!p.alive) continue;
      const isStompAttacker = state.stomp?.attackerIndex === p.index;
      processMovement(p, inputs[p.index]!, prevInputs[p.index]!, m.platforms, isStompAttacker, false);
    }

    // -- Shooting --
    for (const p of state.players) {
      if (!p.alive) continue;
      if (inputs[p.index]!.aimAngle !== undefined) {
        p.aimAngle = inputs[p.index]!.aimAngle;
      }
      if (inputs[p.index]!.shoot && p.weaponCooldown === 0) {
        const result = fireWeapon(p, state.nextProjectileId, state.prngState);
        state.projectiles.push(...result.projectiles);
        state.nextProjectileId = result.nextId;
        state.prngState = result.prngState;
        if (result.projectiles.length > 0) {
          p.weaponCooldown = WEAPON_STATS_COOLDOWN(p.weapon);
        }
      }
    }

    // -- Projectiles --
    updateProjectiles(state, m.platforms);

    // -- Pickups --
    updatePickups(state);

    // -- Kill wall damage --
    if (state.arena.shrinkActive) {
      for (const p of state.players) {
        if (!p.alive) continue;
        if (p.x < state.arena.leftWall || p.x + 24 > state.arena.rightWall) {
          applyDamage(p, KILL_WALL_DAMAGE);
        }
      }
    }

    // -- Out of bounds damage --
    for (const p of state.players) {
      if (!p.alive) continue;
      if (p.x < m.arenaLeft || p.x + 24 > m.arenaRight || p.y > m.arenaBottom) {
        applyDamage(p, OUT_OF_BOUNDS_DAMAGE);
      }
    }

    // -- Death detection --
    for (const p of state.players) {
      if (p.alive && p.hp <= 0) {
        p.alive = false;
        p.hp = 0;
        p.deathLingerTimer = DEATH_LINGER_TICKS;
        p.animState = 'death';
        // If this player was in a stomp, end it
        if (state.stomp) {
          if (state.stomp.attackerIndex === p.index || state.stomp.victimIndex === p.index) {
            state.stomp = null;
          }
        }
      }
    }

    // -- Stomp initiation check (only when no stomp active) --
    if (!state.stomp && round.phase === RoundPhase.Fight) {
      for (const attacker of state.players) {
        const victim = state.players[attacker.index === 0 ? 1 : 0]!;
        if (checkStompInitiation(attacker, victim)) {
          state.stomp = {
            active: true,
            attackerIndex: attacker.index,
            victimIndex: victim.index,
            damage: 0,
            escapeMeter: 0,
            prevEscapeLeft: false,
            prevEscapeRight: false,
          };
          break;
        }
      }
    }
  }

  // -- Round phase transitions --
  if (round.phase === RoundPhase.Spawn && round.tick > SPAWN_FREEZE_TICKS) {
    round.phase = RoundPhase.Fight;
  }

  if (round.phase === RoundPhase.Fight && round.tick >= ARENA_SHRINK_START_TICK) {
    round.phase = RoundPhase.Shrink;
    state.arena.shrinkActive = true;
  }

  // -- Arena shrink --
  if (state.arena.shrinkActive && round.phase !== RoundPhase.Ended) {
    const gap = state.arena.rightWall - state.arena.leftWall;
    if (gap > ARENA_MIN_GAP) {
      state.arena.leftWall += ARENA_SHRINK_SPEED;
      state.arena.rightWall -= ARENA_SHRINK_SPEED;
      if (state.arena.rightWall - state.arena.leftWall < ARENA_MIN_GAP) {
        const mid = (state.arena.leftWall + state.arena.rightWall) / 2;
        state.arena.leftWall = mid - ARENA_MIN_GAP / 2;
        state.arena.rightWall = mid + ARENA_MIN_GAP / 2;
      }
    }
  }

  // -- Round end check --
  if (round.phase !== RoundPhase.Ended) {
    const p0Dead = !p0!.alive;
    const p1Dead = !p1!.alive;
    const timeout = round.tick >= ROUND_TIME_TICKS;

    let roundEnded = false;

    if (p0Dead && p1Dead) {
      round.winner = null;
      round.isDraw = true;
      roundEnded = true;
    } else if (p0Dead) {
      round.winner = 1;
      roundEnded = true;
    } else if (p1Dead) {
      round.winner = 0;
      roundEnded = true;
    } else if (timeout) {
      if (p0!.hp > p1!.hp) round.winner = 0;
      else if (p1!.hp > p0!.hp) round.winner = 1;
      else { round.winner = null; round.isDraw = true; }
      roundEnded = true;
    }

    if (roundEnded) {
      round.phase = RoundPhase.Ended;
      if (round.winner !== null) {
        round.scores[round.winner]++;
      }
      state.stomp = null;
      state.projectiles = [];

      // Match end check
      const [s0, s1] = round.scores;
      if (s0! >= ROUNDS_TO_WIN) {
        state.matchWinner = 0;
        state.matchPhase = MatchPhase.Ended;
      } else if (s1! >= ROUNDS_TO_WIN) {
        state.matchWinner = 1;
        state.matchPhase = MatchPhase.Ended;
      } else if (round.roundNumber >= 3) {
        // Round 3 played — whoever has more wins takes match
        if (s0! > s1!) state.matchWinner = 0;
        else if (s1! > s0!) state.matchWinner = 1;
        else state.matchWinner = null; // draw
        state.matchPhase = MatchPhase.Ended;
      } else {
        // Queue next round
        state.matchPhase = MatchPhase.Intermission;
        state.intermissionTick = INTERMISSION_TICKS;
      }
    }
  }

  return state;
}

/** Respawn players and reset arena for the next round. */
function startNextRound(state: GameState, map: MapData): void {
  const [spawn0, spawn1] = map.spawnPoints;
  state.round.roundNumber++;
  state.round.phase = RoundPhase.Spawn;
  state.round.tick = 0;
  state.round.winner = null;
  state.round.isDraw = false;
  state.matchPhase = MatchPhase.Playing;

  const [p0, p1] = state.players;
  resetPlayer(p0!, 0, spawn0!.x, spawn0!.y);
  resetPlayer(p1!, 1, spawn1!.x, spawn1!.y);

  state.projectiles = [];
  state.pickups = createInitialPickups(map);
  state.stomp = null;
  state.arena = { leftWall: 0, rightWall: ARENA_W, shrinkActive: false };
}

function resetPlayer(p: PlayerState, index: 0 | 1, x: number, y: number): void {
  p.x = x;
  p.y = y - 32;
  p.vx = 0;
  p.vy = 0;
  p.hp = MAX_HP;
  p.alive = true;
  p.grounded = false;
  p.wallContact = 0;
  p.doubleJumpAvailable = false;
  p.weapon = WeaponType.Pistol;
  p.weaponCooldown = 0;
  p.stompImmunity = 0;
  p.deathLingerTimer = 0;
  p.animState = 'idle';
  p.facing = (index === 0 ? 1 : -1) as 1 | -1;
}

import { WEAPON_STATS } from './constants.js';
function WEAPON_STATS_COOLDOWN(weapon: WeaponType): number {
  return WEAPON_STATS[weapon].cooldown;
}
