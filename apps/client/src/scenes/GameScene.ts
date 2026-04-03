import Phaser from 'phaser';
import {
  GameState, InputState, MatchPhase, RoundPhase, WeaponType,
  step, createInitialState, createDefaultMap,
  PLAYER_W, PLAYER_H, TICK_RATE,
} from '@arena/sim';
import { PredictionManager } from '../networking/prediction-manager.js';
import { OpponentInterpolation } from '../networking/interpolation.js';
import { networkManager } from '../networking/network-manager.js';
import { eventBridge } from '../bridge/EventBridge.js';

const WEAPON_TEXTURE: Record<WeaponType, string> = {
  [WeaponType.Pistol]: 'bullet',
  [WeaponType.Shotgun]: 'pellet',
  [WeaponType.Sniper]: 'sniper-bolt',
  [WeaponType.Rocket]: 'rocket',
  [WeaponType.SMG]: 'bullet',
};

const PICKUP_TEXTURE: Record<WeaponType, string> = {
  [WeaponType.Pistol]: 'pickup-pistol',
  [WeaponType.Shotgun]: 'pickup-shotgun',
  [WeaponType.Sniper]: 'pickup-sniper',
  [WeaponType.Rocket]: 'pickup-rocket',
  [WeaponType.SMG]: 'pickup-smg',
};

export interface GameSceneData {
  mode: 'solo' | 'network';
  localPlayerIndex?: 0 | 1;
}

export class GameScene extends Phaser.Scene {
  private map = createDefaultMap();
  private mode: 'solo' | 'network' = 'solo';
  private localPlayerIndex: 0 | 1 = 0;

  // Solo mode
  private soloState!: GameState;
  private soloInputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private soloPrevInputs: [InputState, InputState] = [defaultInput(), defaultInput()];

  // Network mode
  private prediction = new PredictionManager();
  private opponentInterp = new OpponentInterpolation(TICK_RATE);
  private networkState: GameState | null = null;
  private networkTick = 0;

  // Shared state for rendering
  private renderState!: GameState;

  private tickTimer = 0;
  private readonly MS_PER_TICK = 1000 / TICK_RATE;

  // Input
  private curInput: InputState = defaultInput();
  private prevInput: InputState = defaultInput();
  private wasd!: { up: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key; shoot: Phaser.Input.Keyboard.Key };

  // Phaser display objects
  private playerSprites: Phaser.GameObjects.Image[] = [];
  private hpBars: Phaser.GameObjects.Graphics[] = [];
  private projectileGroup!: Phaser.GameObjects.Group;
  private pickupGroup!: Phaser.GameObjects.Group;
  private leftWall!: Phaser.GameObjects.Image;
  private rightWall!: Phaser.GameObjects.Image;
  private hud!: {
    timer: Phaser.GameObjects.Text;
    score: Phaser.GameObjects.Text;
    round: Phaser.GameObjects.Text;
    phase: Phaser.GameObjects.Text;
    weapons: Phaser.GameObjects.Text[];
    ping: Phaser.GameObjects.Text;
  };
  private killFeed: Phaser.GameObjects.Text[] = [];
  private networkUnsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: 'GameScene' });
  }

  init(data: GameSceneData): void {
    this.mode = data.mode ?? 'solo';
    this.localPlayerIndex = data.localPlayerIndex ?? 0;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0a0a1a');

    // Draw platforms
    const platGfx = this.add.graphics();
    for (const plat of this.map.platforms) {
      platGfx.fillStyle(0x2a2a4a, 1);
      platGfx.fillRect(plat.x, plat.y, plat.w, plat.h);
      platGfx.lineStyle(2, 0x4ecdc4, 0.3);
      platGfx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }

    // Players
    this.playerSprites = [
      this.add.image(0, 0, 'player0').setOrigin(0, 0),
      this.add.image(0, 0, 'player1').setOrigin(0, 0),
    ];
    this.hpBars = [this.add.graphics(), this.add.graphics()];

    this.projectileGroup = this.add.group();
    this.pickupGroup = this.add.group();

    this.leftWall = this.add.image(0, 0, 'kill-wall').setOrigin(0, 0).setVisible(false);
    this.rightWall = this.add.image(0, 0, 'kill-wall').setOrigin(0, 0).setVisible(false);

    // HUD
    const W = this.cameras.main.width;
    this.hud = {
      timer: this.add.text(W / 2, 8, '30', { fontFamily: 'Press Start 2P', fontSize: '20px', color: '#ffd700' }).setOrigin(0.5, 0).setDepth(5),
      score: this.add.text(W / 2, 36, '0 — 0', { fontFamily: 'Press Start 2P', fontSize: '12px', color: '#ffffff' }).setOrigin(0.5, 0).setDepth(5),
      round: this.add.text(W / 2, 54, 'ROUND 1', { fontFamily: 'Press Start 2P', fontSize: '9px', color: '#4ecdc4' }).setOrigin(0.5, 0).setDepth(5),
      phase: this.add.text(W / 2, this.cameras.main.height / 2, '', { fontFamily: 'Press Start 2P', fontSize: '22px', color: '#ffd700', stroke: '#000000', strokeThickness: 4 }).setOrigin(0.5, 0.5).setDepth(10),
      weapons: [
        this.add.text(10, 10, 'PISTOL', { fontFamily: 'Press Start 2P', fontSize: '7px', color: '#4ecdc4' }).setDepth(5),
        this.add.text(W - 10, 10, 'PISTOL', { fontFamily: 'Press Start 2P', fontSize: '7px', color: '#ff8c42' }).setOrigin(1, 0).setDepth(5),
      ],
      ping: this.add.text(W - 6, 56, '', { fontFamily: 'JetBrains Mono', fontSize: '9px', color: '#555577' }).setOrigin(1, 0).setDepth(5),
    };

    // Input
    const kb = this.input.keyboard!;
    this.wasd = {
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      shoot: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
    };

    // Mode setup
    if (this.mode === 'solo') {
      this.soloState = createInitialState(['Player', 'Bot'], this.map);
      this.renderState = this.soloState;
    } else {
      this.setupNetworkListeners();
    }
  }

  private setupNetworkListeners(): void {
    const unsub1 = networkManager.on('welcome', ({ playerIndex }) => {
      this.localPlayerIndex = playerIndex;
    });

    const unsub2 = networkManager.on('gameState', ({ state, tick }) => {
      this.networkTick = tick;

      // Update opponent interpolation
      const remoteIdx = this.localPlayerIndex === 0 ? 1 : 0;
      const remotePlayer = state.players[remoteIdx];
      if (remotePlayer) this.opponentInterp.push(remotePlayer);

      // Extract remote input from server state for prediction replay
      // (We approximate from the state — server sends last inputs separately in a future improvement)
      this.networkState = state;

      // Reconcile prediction
      if (this.prediction.state) {
        this.renderState = this.prediction.reconcile(state, tick);
      } else {
        this.prediction.init(state, this.localPlayerIndex);
        this.renderState = state;
      }
    });

    const unsub3 = networkManager.on('matchEnd', ({ winner, scores }) => {
      eventBridge.emit('MATCH_ENDED', { winner: winner ?? null, scores: scores as [number, number] });
    });

    this.networkUnsubscribers.push(unsub1, unsub2, unsub3);
  }

  shutdown(): void {
    this.networkUnsubscribers.forEach((u) => u());
    this.networkUnsubscribers = [];
  }

  update(_time: number, delta: number): void {
    this.tickTimer += delta;

    while (this.tickTimer >= this.MS_PER_TICK) {
      this.prevInput = { ...this.curInput };
      this.gatherInput();

      if (this.mode === 'solo') {
        this.soloTick();
      } else {
        this.networkTick_();
      }

      this.tickTimer -= this.MS_PER_TICK;
    }

    this.renderFrame();
  }

  private gatherInput(): void {
    const prev = this.prevInput;
    void prev;
    const p = this.mode === 'solo'
      ? this.soloState.players[0]!
      : (this.renderState?.players[this.localPlayerIndex] ?? { x: 400, y: 300 });

    const wx = this.input.activePointer.worldX;
    const wy = this.input.activePointer.worldY;

    this.curInput = {
      left: this.wasd.left.isDown,
      right: this.wasd.right.isDown,
      jump: this.wasd.up.isDown,
      shoot: this.input.activePointer.isDown || this.wasd.shoot.isDown,
      interact: false,
      aimAngle: Math.atan2(wy - (p.y + PLAYER_H / 2), wx - (p.x + PLAYER_W / 2)),
    };
  }

  private soloTick(): void {
    this.soloPrevInputs = [{ ...this.soloInputs[0] }, { ...this.soloInputs[1] }];
    this.soloInputs[0] = { ...this.curInput };
    this.botInput();

    this.soloState = step(this.soloState, this.soloInputs, this.soloPrevInputs, this.map);
    this.renderState = this.soloState;
  }

  private networkTick_(): void {
    if (!this.prediction.state) return;
    this.renderState = this.prediction.predict(this.curInput, this.prevInput);
    // Send input to server
    networkManager.sendInput(this.curInput);
  }

  private botInput(): void {
    const bot = this.soloState.players[1]!;
    const target = this.soloState.players[0]!;
    if (!bot.alive || !target.alive) {
      this.soloInputs[1] = defaultInput();
      return;
    }
    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    this.soloInputs[1] = {
      left: dx < -10,
      right: dx > 10,
      jump: bot.grounded && dy < -80,
      shoot: Math.abs(dx) < 300,
      interact: false,
      aimAngle: Math.atan2(dy + PLAYER_H / 2, dx + PLAYER_W / 2),
    };
  }

  private renderFrame(): void {
    if (!this.renderState) return;
    const { players, projectiles, pickups, arena, round, matchPhase } = this.renderState;
    const W = this.cameras.main.width;

    // Players
    for (let i = 0; i < 2; i++) {
      const p = players[i]!;
      const sprite = this.playerSprites[i]!;
      const bar = this.hpBars[i]!;

      // In network mode, use smoothed position for local player
      let rx = p.x, ry = p.y;
      if (this.mode === 'network' && i === this.localPlayerIndex) {
        const smooth = this.prediction.smoothedPosition;
        rx = smooth.x;
        ry = smooth.y;
      } else if (this.mode === 'network' && i !== this.localPlayerIndex) {
        const interp = this.opponentInterp.getInterpolated();
        if (interp) { rx = interp.x; ry = interp.y; }
      }

      sprite.setPosition(rx, ry).setVisible(p.alive || p.deathLingerTimer > 0);
      sprite.setAlpha(p.alive ? 1 : 0.3);
      sprite.setFlipX(p.facing === -1);

      bar.clear();
      if (p.alive || p.deathLingerTimer > 0) {
        const bx = rx - 3, by = ry - 10;
        bar.fillStyle(0x222233).fillRect(bx, by, 30, 4);
        const frac = p.hp / 100;
        const col = frac > 0.5 ? 0x44ff88 : frac > 0.25 ? 0xffaa00 : 0xff4444;
        bar.fillStyle(col).fillRect(bx, by, 30 * frac, 4);
      }
    }

    // Projectiles
    this.projectileGroup.clear(true, true);
    for (const proj of projectiles) {
      const img = this.add.image(proj.x, proj.y, WEAPON_TEXTURE[proj.weapon] ?? 'bullet');
      img.setRotation(Math.atan2(proj.vy, proj.vx));
      this.projectileGroup.add(img);
    }

    // Pickups
    this.pickupGroup.clear(true, true);
    for (const pickup of pickups) {
      if (pickup.respawnTimer > 0) continue;
      const img = this.add.image(pickup.x, pickup.y, PICKUP_TEXTURE[pickup.weapon] ?? 'pickup-pistol');
      img.setRotation(this.time.now * 0.002);
      this.pickupGroup.add(img);
    }

    // Kill walls
    if (arena.shrinkActive) {
      this.leftWall.setVisible(true).setPosition(arena.leftWall - 8, 0);
      this.rightWall.setVisible(true).setPosition(arena.rightWall, 0);
    } else {
      this.leftWall.setVisible(false);
      this.rightWall.setVisible(false);
    }

    // HUD
    const secs = Math.ceil(Math.max(0, 1800 - round.tick) / 60);
    this.hud.timer.setText(String(secs)).setColor(secs <= 10 ? '#ff4444' : '#ffd700');
    this.hud.score.setText(`${round.scores[0]} — ${round.scores[1]}`);
    this.hud.round.setText(`ROUND ${round.roundNumber}`);
    this.hud.weapons[0]?.setText(players[0]!.weapon.toUpperCase());
    this.hud.weapons[1]?.setText(players[1]!.weapon.toUpperCase());
    if (this.mode === 'network') this.hud.ping.setText(`tick ${this.networkTick}`);

    // Phase overlay
    const showPhase = (text: string) => this.hud.phase.setVisible(true).setText(text);
    if (matchPhase === MatchPhase.Countdown) {
      const c = Math.ceil(this.renderState.countdownTick / 60);
      showPhase(c > 0 ? String(c) : 'FIGHT!');
    } else if (round.phase === RoundPhase.Spawn && round.tick <= 60) {
      const c = Math.ceil((60 - round.tick) / 20);
      showPhase(c > 0 ? String(c) : 'FIGHT!');
    } else if (round.phase === RoundPhase.Ended) {
      const name = round.winner !== null ? players[round.winner]!.id : 'DRAW';
      showPhase(`${name} WINS ROUND!`);
    } else if (matchPhase === MatchPhase.Intermission) {
      showPhase('NEXT ROUND...');
    } else if (matchPhase === MatchPhase.Ended) {
      const winner = this.renderState.matchWinner;
      const name = winner !== null ? players[winner]!.id : 'DRAW';
      showPhase(`${name} WINS!\n\nClick to restart`);
      if (this.input.activePointer.isDown) {
        if (this.mode === 'solo') {
          this.soloState = createInitialState(['Player', 'Bot'], this.map);
        }
      }
    } else {
      this.hud.phase.setVisible(false);
    }

    void W;
  }
}

function defaultInput(): InputState {
  return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
}
