import Phaser from 'phaser';
import {
  GameState, InputState, MatchPhase, RoundPhase, WeaponType,
  step, createInitialState, createDefaultMap,
  PLAYER_W, PLAYER_H, PICKUP_W, PICKUP_H, TICK_RATE,
} from '@arena/sim';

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

export class GameScene extends Phaser.Scene {
  private state!: GameState;
  private map = createDefaultMap();
  private inputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private prevInputs: [InputState, InputState] = [defaultInput(), defaultInput()];
  private tickTimer = 0;
  private readonly MS_PER_TICK = 1000 / TICK_RATE;

  // Phaser objects
  private playerSprites: [Phaser.GameObjects.Image, Phaser.GameObjects.Image] = [] as unknown as [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private playerHpBars: [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics] = [] as unknown as [Phaser.GameObjects.Graphics, Phaser.GameObjects.Graphics];
  private projectileGroup!: Phaser.GameObjects.Group;
  private pickupGroup!: Phaser.GameObjects.Group;
  private leftWall!: Phaser.GameObjects.Image;
  private rightWall!: Phaser.GameObjects.Image;
  private hud!: {
    timer: Phaser.GameObjects.Text;
    score: Phaser.GameObjects.Text;
    round: Phaser.GameObjects.Text;
    phase: Phaser.GameObjects.Text;
    weapons: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  };
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    up: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    shoot: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super({ key: 'GameScene' });
  }

  create(): void {
    const { width, height } = this.cameras.main;

    // Camera background
    this.cameras.main.setBackgroundColor('#0a0a1a');

    // Draw platforms
    const platGfx = this.add.graphics();
    for (const plat of this.map.platforms) {
      platGfx.fillStyle(0x3a3a5c, 1);
      platGfx.fillRect(plat.x, plat.y, plat.w, plat.h);
      platGfx.lineStyle(2, 0x4ecdc4, 0.4);
      platGfx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }

    // Player sprites
    this.playerSprites = [
      this.add.image(0, 0, 'player0').setOrigin(0, 0),
      this.add.image(0, 0, 'player1').setOrigin(0, 0),
    ];

    // HP bars (graphics objects drawn each frame)
    this.playerHpBars = [this.add.graphics(), this.add.graphics()];

    // Projectiles
    this.projectileGroup = this.add.group();

    // Pickups
    this.pickupGroup = this.add.group();

    // Kill walls
    this.leftWall = this.add.image(0, 0, 'kill-wall').setOrigin(0, 0).setVisible(false);
    this.rightWall = this.add.image(0, 0, 'kill-wall').setOrigin(0, 0).setVisible(false);

    // HUD
    this.hud = {
      timer: this.add.text(width / 2, 8, '30', {
        fontFamily: 'Press Start 2P',
        fontSize: '20px',
        color: '#ffd700',
      }).setOrigin(0.5, 0),
      score: this.add.text(width / 2, 36, '0 — 0', {
        fontFamily: 'Press Start 2P',
        fontSize: '12px',
        color: '#ffffff',
      }).setOrigin(0.5, 0),
      round: this.add.text(width / 2, 56, 'ROUND 1', {
        fontFamily: 'Press Start 2P',
        fontSize: '10px',
        color: '#4ecdc4',
      }).setOrigin(0.5, 0),
      phase: this.add.text(width / 2, height / 2, '', {
        fontFamily: 'Press Start 2P',
        fontSize: '24px',
        color: '#ffd700',
      }).setOrigin(0.5, 0.5).setDepth(10),
      weapons: [
        this.add.text(10, 10, 'PISTOL', {
          fontFamily: 'Press Start 2P',
          fontSize: '8px',
          color: '#4ecdc4',
        }),
        this.add.text(width - 10, 10, 'PISTOL', {
          fontFamily: 'Press Start 2P',
          fontSize: '8px',
          color: '#ff8c42',
        }).setOrigin(1, 0),
      ],
    };

    // Input
    this.cursors = this.input.keyboard!.createCursorKeys();
    const kb = this.input.keyboard!;
    this.wasd = {
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      shoot: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
    };

    // Initial state: solo vs bot
    this.state = createInitialState(['Player', 'Bot'], this.map);
    this.tickTimer = 0;
  }

  update(time: number, delta: number): void {
    this.tickTimer += delta;

    // Run sim ticks to catch up
    while (this.tickTimer >= this.MS_PER_TICK) {
      this.prevInputs = [{ ...this.inputs[0] }, { ...this.inputs[1] }];
      this.gatherInput();
      this.botInput();
      this.state = step(this.state, this.inputs, this.prevInputs, this.map);
      this.tickTimer -= this.MS_PER_TICK;
    }

    this.renderState();
  }

  private gatherInput(): void {
    const { left, right, up } = this.cursors;
    const cam = this.cameras.main;

    // Player 0: WASD + mouse
    const i0 = this.inputs[0]!;
    i0.left = this.wasd.left.isDown;
    i0.right = this.wasd.right.isDown;
    i0.jump = this.wasd.up.isDown;
    i0.shoot = this.input.activePointer.isDown || this.wasd.shoot.isDown;

    const p0 = this.state.players[0]!;
    const wx = this.input.activePointer.worldX ?? (p0.x + PLAYER_W / 2 + 50);
    const wy = this.input.activePointer.worldY ?? (p0.y + PLAYER_H / 2);
    i0.aimAngle = Math.atan2(wy - (p0.y + PLAYER_H / 2), wx - (p0.x + PLAYER_W / 2));

    void cam;
    void left; void right; void up;
  }

  private botInput(): void {
    // Very simple bot: chase player 0 and shoot at it
    const bot = this.state.players[1]!;
    const target = this.state.players[0]!;
    const i1 = this.inputs[1]!;

    if (!bot.alive || !target.alive) {
      i1.left = i1.right = i1.jump = i1.shoot = false;
      return;
    }

    const dx = target.x - bot.x;
    const dy = target.y - bot.y;

    i1.left = dx < -10;
    i1.right = dx > 10;
    i1.jump = bot.grounded && (dy < -80 || !bot.grounded);
    i1.shoot = Math.abs(dx) < 300;
    i1.aimAngle = Math.atan2(dy + PLAYER_H / 2, dx + PLAYER_W / 2);
  }

  private renderState(): void {
    const { width, height } = this.cameras.main;
    const { players, projectiles, pickups, arena, round, matchPhase } = this.state;

    // Players
    for (let i = 0; i < 2; i++) {
      const p = players[i]!;
      const sprite = this.playerSprites[i]!;
      sprite.setPosition(p.x, p.y);
      sprite.setVisible(p.alive || p.deathLingerTimer > 0);
      sprite.setAlpha(p.alive ? 1 : 0.4);
      if (p.facing === -1) {
        sprite.setFlipX(true);
      } else {
        sprite.setFlipX(false);
      }

      // HP bar above player
      const hpBar = this.playerHpBars[i]!;
      hpBar.clear();
      if (p.alive || p.deathLingerTimer > 0) {
        const barW = 30;
        const barH = 4;
        const bx = p.x - 3;
        const by = p.y - 10;
        hpBar.fillStyle(0x333344);
        hpBar.fillRect(bx, by, barW, barH);
        const hpFrac = p.hp / 100;
        const hpColor = hpFrac > 0.5 ? 0x44ff88 : hpFrac > 0.25 ? 0xffaa00 : 0xff4444;
        hpBar.fillStyle(hpColor);
        hpBar.fillRect(bx, by, barW * hpFrac, barH);
      }
    }

    // Projectiles
    this.projectileGroup.clear(true, true);
    for (const proj of projectiles) {
      const tex = WEAPON_TEXTURE[proj.weapon] ?? 'bullet';
      const img = this.add.image(proj.x, proj.y, tex);
      img.setRotation(Math.atan2(proj.vy, proj.vx));
      this.projectileGroup.add(img);
    }

    // Pickups
    this.pickupGroup.clear(true, true);
    for (const pickup of pickups) {
      if (pickup.respawnTimer > 0) continue;
      const tex = PICKUP_TEXTURE[pickup.weapon] ?? 'pickup-pistol';
      const img = this.add.image(pickup.x, pickup.y, tex);
      img.setRotation(this.time.now * 0.002); // slow spin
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
    const roundTicksLeft = Math.max(0, 1800 - round.tick);
    const secsLeft = Math.ceil(roundTicksLeft / 60);
    this.hud.timer.setText(String(secsLeft));
    this.hud.timer.setColor(secsLeft <= 10 ? '#ff4444' : '#ffd700');
    this.hud.score.setText(`${round.scores[0]} — ${round.scores[1]}`);
    this.hud.round.setText(`ROUND ${round.roundNumber}`);
    this.hud.weapons[0]!.setText(players[0]!.weapon.toUpperCase());
    this.hud.weapons[1]!.setText(players[1]!.weapon.toUpperCase());

    // Phase overlay
    if (round.phase === RoundPhase.Spawn) {
      const countdown = Math.ceil((60 - round.tick) / 20);
      this.hud.phase.setVisible(true).setText(countdown > 0 ? String(countdown) : 'FIGHT!');
    } else if (round.phase === RoundPhase.Ended) {
      const winner = round.winner !== null ? players[round.winner]!.id : 'DRAW';
      this.hud.phase.setVisible(true).setText(`${winner} WINS ROUND!`);
    } else if (matchPhase === MatchPhase.Intermission) {
      this.hud.phase.setVisible(true).setText('NEXT ROUND...');
    } else if (matchPhase === MatchPhase.Ended) {
      const winner = this.state.matchWinner !== null ? players[this.state.matchWinner]!.id : 'DRAW';
      this.hud.phase.setVisible(true).setText(`${winner} WINS!\n\nClick to restart`);
      if (this.input.activePointer.isDown) {
        this.state = createInitialState(['Player', 'Bot'], this.map);
      }
    } else {
      this.hud.phase.setVisible(false);
    }

    void width; void height;
  }
}

function defaultInput(): InputState {
  return { left: false, right: false, jump: false, shoot: false, interact: false, aimAngle: 0 };
}
