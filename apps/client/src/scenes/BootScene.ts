import Phaser from 'phaser';

/** Loads all game assets then transitions to GameScene. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    // Progress bar
    const { width, height } = this.cameras.main;
    const progressBg = this.add.rectangle(width / 2, height / 2, 400, 20, 0x222244);
    const progressBar = this.add.rectangle(width / 2 - 200, height / 2, 0, 20, 0xffd700);
    progressBg;

    this.load.on('progress', (value: number) => {
      progressBar.setSize(400 * value, 20);
    });

    // Load placeholder graphics (generated via canvas in PreloadScene)
    // In production these would be real spritesheet PNGs
    // For now we generate placeholder textures in create()
  }

  create(): void {
    this.generatePlaceholderTextures();
    this.scene.start('GameScene');
  }

  /**
   * Generates placeholder colored rectangle textures for all game sprites.
   * These will be replaced with real pixel art in T9 polish.
   */
  private generatePlaceholderTextures(): void {
    // Player 0 (cyan)
    this.createColorTexture('player0', 24, 32, 0x4ecdc4);
    // Player 1 (orange)
    this.createColorTexture('player1', 24, 32, 0xff8c42);
    // Platform tile
    this.createColorTexture('platform', 32, 32, 0x3a3a5c);
    // Projectiles
    this.createColorTexture('bullet', 6, 6, 0xffd700);
    this.createColorTexture('pellet', 4, 4, 0xff6666);
    this.createColorTexture('sniper-bolt', 12, 3, 0x00ffff);
    this.createColorTexture('rocket', 10, 6, 0xff4400);
    // Weapon pickups
    this.createColorTexture('pickup-pistol', 20, 20, 0xaaaaff);
    this.createColorTexture('pickup-shotgun', 20, 20, 0xff8844);
    this.createColorTexture('pickup-sniper', 20, 20, 0x44ff88);
    this.createColorTexture('pickup-rocket', 20, 20, 0xff4444);
    this.createColorTexture('pickup-smg', 20, 20, 0xffff44);
    // Kill wall
    this.createColorTexture('kill-wall', 8, 600, 0xff0000);
  }

  private createColorTexture(key: string, w: number, h: number, color: number): void {
    if (this.textures.exists(key)) return;
    const gfx = this.make.graphics({ x: 0, y: 0 });
    gfx.fillStyle(color, 1);
    gfx.fillRect(0, 0, w, h);
    gfx.generateTexture(key, w, h);
    gfx.destroy();
  }
}
