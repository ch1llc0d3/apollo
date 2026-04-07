/**
 * Apollo the Rocket — dodge (Phaser 3)
 * Pulido: parallax, partículas, audio procedural, récord, juice.
 */

const STORAGE_KEY = 'apolloRocketBest_v1';

const AudioSynth = {
  ctx: null,
  ensure() {
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    this.ctx = new Ctx();
    return this.ctx;
  },
  resume() {
    const c = this.ensure();
    if (c && c.state === 'suspended') c.resume();
  },
  tone(freq, dur, type = 'sine', vol = 0.06, freqEnd = null) {
    const c = this.ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (freqEnd != null) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur);
  },
  blip() {
    this.tone(880, 0.06, 'sine', 0.05, 1320);
  },
  milestone() {
    this.tone(523, 0.08, 'triangle', 0.07, 784);
    this.timeId = window.setTimeout(() => this.tone(784, 0.1, 'triangle', 0.06, 1046), 70);
  },
  crash() {
    const c = this.ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const dur = 0.35;
    const bufferSize = c.sampleRate * dur;
    const noise = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = c.createBufferSource();
    src.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(800, t0);
    f.frequency.exponentialRampToValueAtTime(80, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur);
  },
};

class MainScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MainScene' });
  }

  create() {
    const { width, height } = this.scale;

    this.buildTextures();

    // Fondo gradiente
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x1a0f3d, 0x12082a, 0x060814, 0x0d0820, 1);
    bg.fillRect(0, 0, width, height);
    bg.setDepth(-20);

    // Brillo inferior (atmósfera)
    const glow = this.add.graphics();
    glow.fillGradientStyle(0x4a3080, 0x2a1848, 0x0a0818, 0x060814, 0.4);
    glow.fillRect(0, height * 0.55, width, height * 0.45);
    glow.setDepth(-19);

    this.createStarLayers(width, height);

    const title = this.add
      .text(width / 2, 40, 'APOLLO THE ROCKET', {
        fontFamily: '"Outfit", system-ui, sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffd27a',
      })
      .setOrigin(0.5)
      .setDepth(10);
    title.setShadow(0, 2, 0x4a2060, 6, false, true);

    this.scoreText = this.add
      .text(width / 2, 76, '0', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '32px',
        color: '#f0f8ff',
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.bestText = this.add
      .text(width / 2, 108, '', {
        fontFamily: '"Outfit", sans-serif',
        fontSize: '13px',
        color: '#7a9cbd',
      })
      .setOrigin(0.5)
      .setDepth(10);

    const saved = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    this.highScore = Number.isFinite(saved) ? saved : 0;
    this.refreshBestLabel();

    this.hint = this.add
      .text(width / 2, height - 36, '← →   ·   arrastra el dedo', {
        fontFamily: '"Outfit", sans-serif',
        fontSize: '14px',
        color: '#5a7a9a',
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.hintTween = this.tweens.add({
      targets: this.hint,
      alpha: 0.45,
      duration: 1400,
      yoyo: true,
      repeat: -1,
    });

    this.player = this.createApollo(width / 2, height - 130);
    this.physics.add.existing(this.player);
    this.player.body.setCollideWorldBounds(true);
    this.player.body.setSize(44, 36);
    this.player.body.setOffset(10, 28);
    this.player.body.setDragX(920);
    this.player.body.setMaxVelocity(460, 460);

    this.playerGraphics = this.player.getAt(0);

    this.engineGlow = this.add.graphics();
    this.engineGlow.setDepth(this.player.depth - 1);
    this.player.engineGlow = this.engineGlow;

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);

    this.obstacles = this.physics.add.group();
    this.spawnTimer = this.time.addEvent({
      delay: 880,
      callback: () => this.spawnObstacle(),
      loop: true,
    });

    this.physics.add.overlap(this.player, this.obstacles, () => this.gameOver());

    this.score = 0;
    this.lastMilestone = 0;
    this.gameOverFlag = false;
    this.difficulty = 1;

    this.input.addPointer(2);
    this.input.on('pointerdown', () => AudioSynth.resume());

    this.particles = this.add.particles(0, 0, 'puff', {
      lifespan: { min: 280, max: 420 },
      speedX: { min: -120, max: 120 },
      speedY: { min: 40, max: 160 },
      scale: { start: 0.45, end: 0 },
      alpha: { start: 0.55, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
      tint: [0xffaa77, 0xffcc99, 0xff8844],
    });
    this.particles.setDepth(5);

    this.debris = this.add.particles(0, 0, 'shard', {
      lifespan: { min: 400, max: 700 },
      speed: { min: 180, max: 420 },
      angle: { min: 0, max: 360 },
      rotate: { min: 0, max: 360 },
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.9, end: 0 },
      gravityY: 120,
      emitting: false,
      blendMode: Phaser.BlendModes.NORMAL,
      tint: [0xc45c3e, 0xffc233, 0xffffff, 0x8b4545],
    });
    this.debris.setDepth(15);

    this.cameras.main.fadeIn(420, 0, 0, 0);
  }

  buildTextures() {
    const starG = this.make.graphics({ x: 0, y: 0, add: false });
    starG.fillStyle(0xffffff, 1);
    starG.fillCircle(4, 4, 3);
    starG.generateTexture('star', 8, 8);
    starG.destroy();

    const puff = this.make.graphics({ x: 0, y: 0, add: false });
    puff.fillStyle(0xffffff, 0.9);
    puff.fillCircle(8, 8, 8);
    puff.generateTexture('puff', 16, 16);
    puff.destroy();

    const shard = this.make.graphics({ x: 0, y: 0, add: false });
    shard.fillStyle(0xffffff);
    shard.fillTriangle(0, 8, 8, 0, 16, 12);
    shard.generateTexture('shard', 16, 16);
    shard.destroy();
  }

  createStarLayers(width, height) {
    this.starsBack = this.add.group();
    for (let i = 0; i < 45; i++) {
      const s = this.add.image(
        Phaser.Math.Between(0, width),
        Phaser.Math.Between(0, height),
        'star'
      );
      s.setScale(Phaser.Math.FloatBetween(0.25, 0.65));
      s.setAlpha(Phaser.Math.FloatBetween(0.15, 0.45));
      s.starSpeed = Phaser.Math.FloatBetween(18, 45);
      s.setTint(0xaaccff);
      this.starsBack.add(s);
    }

    this.starsFront = this.add.group();
    for (let i = 0; i < 35; i++) {
      const s = this.add.image(
        Phaser.Math.Between(0, width),
        Phaser.Math.Between(0, height),
        'star'
      );
      s.setScale(Phaser.Math.FloatBetween(0.5, 1.1));
      s.setAlpha(Phaser.Math.FloatBetween(0.35, 0.95));
      s.starSpeed = Phaser.Math.FloatBetween(55, 130);
      this.starsFront.add(s);
    }
  }

  refreshBestLabel() {
    this.bestText.setText(this.highScore > 0 ? `Récord: ${this.highScore}` : '');
  }

  createApollo(x, y) {
    const container = this.add.container(x, y);
    container.setDepth(8);

    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(0, 40, 54, 15);
    g.fillStyle(0xc45c3e);
    g.fillRoundedRect(-28, -6, 56, 42, 14);
    g.fillStyle(0xe8a078);
    g.fillEllipse(0, 14, 38, 24);
    g.fillStyle(0xb84a32);
    g.lineStyle(2, 0x8b3020);
    g.strokeRoundedRect(-28, -6, 56, 42, 14);
    g.fillStyle(0xc45c3e);
    g.fillCircle(0, -22, 27);
    g.fillStyle(0xd4785a);
    g.fillEllipse(19, -17, 24, 17);
    g.fillStyle(0x2a1810);
    g.fillEllipse(30, -17, 9, 7);
    g.fillStyle(0xa83c28);
    g.fillTriangle(-24, -40, -8, -52, -14, -28);
    g.fillTriangle(10, -46, 28, -38, 18, -26);
    g.fillStyle(0xffffff);
    g.fillEllipse(-10, -30, 15, 17);
    g.fillEllipse(8, -32, 15, 17);
    g.fillStyle(0x1a1010);
    g.fillCircle(-8, -28, 5);
    g.fillCircle(10, -30, 5);
    g.fillStyle(0xffffff, 0.75);
    g.fillCircle(-6, -30, 2.5);
    g.fillCircle(12, -32, 2.5);
    g.lineStyle(5, 0xffc233);
    g.strokeCircle(0, -4, 31);

    container.add(g);
    container.setSize(64, 76);
    return container;
  }

  spawnObstacle() {
    if (this.gameOverFlag) return;

    const { width } = this.scale;
    const x = Phaser.Math.Between(48, width - 48);
    const obs = this.add.container(x, -50);
    obs.setDepth(6);

    const kind = Phaser.Math.Between(0, 2);
    const gr = this.add.graphics();

    if (kind === 0) {
      gr.fillStyle(0x5a4a6a, 1);
      gr.fillCircle(0, 0, 24);
      gr.fillStyle(0x3a2a4a);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        gr.fillCircle(Math.cos(a) * 13, Math.sin(a) * 13, 7);
      }
      gr.lineStyle(2, 0x9a80c0, 0.6);
      gr.strokeCircle(0, 0, 24);
    } else if (kind === 1) {
      gr.fillStyle(0x9b3535);
      gr.fillCircle(0, 0, 20);
      gr.lineStyle(2, 0xff5555, 0.9);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        gr.lineBetween(
          Math.cos(a) * 14,
          Math.sin(a) * 14,
          Math.cos(a) * 26,
          Math.sin(a) * 26
        );
      }
    } else {
      gr.fillStyle(0xffe066);
      gr.fillTriangle(-10, -28, 14, 2, -6, 2);
      gr.fillStyle(0xffaa00);
      gr.fillTriangle(6, 2, -14, 28, 2, 6);
      gr.lineStyle(2, 0xffffff, 0.5);
      gr.strokeTriangle(-10, -28, 14, 2, -6, 2);
    }

    obs.add(gr);
    obs.setSize(52, 52);
    obs.kind = kind;
    this.physics.add.existing(obs);
    const vy = 130 + this.difficulty * 38 + Phaser.Math.Between(0, 70);
    obs.body.setVelocityY(vy);
    obs.body.setAllowGravity(false);
    obs.spin = Phaser.Math.FloatBetween(-2.2, 2.2) * (kind === 1 ? 1.8 : 1);
    this.obstacles.add(obs);
  }

  update(time, delta) {
    const dt = delta / 1000;
    const { width, height } = this.scale;

    const moveStars = (group, mult = 1) => {
      group.getChildren().forEach((s) => {
        if (!s || !s.active) return;
        s.y += s.starSpeed * dt * mult;
        if (s.y > height + 12) {
          s.y = -8;
          s.x = Phaser.Math.Between(0, width);
        }
      });
    };
    moveStars(this.starsBack, 1);
    moveStars(this.starsFront, 1);

    if (this.gameOverFlag) return;

    this.difficulty = 1 + Math.floor(this.score / 450);

    const speed = 340;
    let vx = 0;
    if (this.cursors.left.isDown || this.keyA.isDown) vx = -speed;
    if (this.cursors.right.isDown || this.keyD.isDown) vx = speed;

    const p = this.input.activePointer;
    if (p.isDown) {
      const tx = p.worldX;
      const dx = tx - this.player.x;
      vx = Phaser.Math.Clamp(dx * 4.2, -speed * 1.25, speed * 1.25);
    }

    this.player.body.setVelocityX(vx);

    const tilt = Phaser.Math.Clamp(vx * 0.00014, -0.18, 0.18);
    this.player.setRotation(tilt);
    this.playerGraphics.y = Math.sin(time * 0.008) * 1.2;

    this.drawEngine(this.player.x, this.player.y + 38, Math.abs(vx) / speed);

    this.score += Math.floor(9 * dt * 60);
    const txt = String(this.score);
    if (this.scoreText.text !== txt) {
      this.scoreText.setText(txt);
      this.scoreText.setScale(1.08);
      this.tweens.add({
        targets: this.scoreText,
        scale: 1,
        duration: 90,
        ease: 'Quad.easeOut',
      });
    }

    const milestone = Math.floor(this.score / 500);
    if (milestone > this.lastMilestone) {
      this.lastMilestone = milestone;
      AudioSynth.milestone();
      this.cameras.main.flash(120, 40, 30, 60, false, undefined, 0.12);
    }

    this.obstacles.getChildren().forEach((o) => {
      if (!o || !o.active) return;
      o.rotation += (o.spin || 0) * dt;
      if (o.y > height + 90) {
        o.destroy();
      }
    });

    if (vx !== 0 || p.isDown) {
      if (this.hintTween) {
        this.hintTween.stop();
        this.hintTween = null;
      }
      this.tweens.add({ targets: this.hint, alpha: 0, duration: 400 });
    }

    if (Math.abs(vx) > 35 && Math.random() < 10 * dt) {
      this.particles.emitParticleAt(
        this.player.x + Phaser.Math.FloatBetween(-22, 22),
        this.player.y + 36,
        1
      );
    }
  }

  drawEngine(x, y, thrust) {
    const g = this.player.engineGlow;
    g.clear();
    const h = 24 + thrust * 40;
    const alpha = 0.2 + thrust * 0.4;
    g.fillStyle(0xff6622, alpha * 0.85);
    g.fillTriangle(x - 14, y, x + 14, y, x, y + h);
    g.fillStyle(0xffcc66, alpha);
    g.fillTriangle(x - 6, y + 2, x + 6, y + 2, x, y + h * 0.65);
  }

  gameOver() {
    if (this.gameOverFlag) return;
    this.gameOverFlag = true;
    this.spawnTimer.remove(false);

    AudioSynth.crash();
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);

    const px = this.player.x;
    const py = this.player.y;
    this.debris.explode(48, px, py);

    this.tweens.add({
      targets: this.player,
      alpha: 0,
      scale: 0.3,
      angle: Phaser.Math.Between(-40, 40),
      duration: 280,
      ease: 'Cubic.easeIn',
    });

    this.player.engineGlow.clear();

    this.cameras.main.shake(320, 0.014);

    let isNew = false;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(STORAGE_KEY, String(this.highScore));
      isNew = true;
    }

    const { width, height } = this.scale;

    this.time.delayedCall(200, () => {
      const overlay = this.add.rectangle(width / 2, height / 2, width + 4, height + 4, 0x060814, 0.88);
      overlay.setDepth(100);
      overlay.setInteractive();

      const panel = this.add.container(width / 2, height / 2);
      panel.setDepth(101);
      panel.setScale(0.7);
      panel.setAlpha(0);

      const msg = this.add
        .text(0, -72, '¡Apollo se chocó!', {
          fontFamily: '"Outfit", sans-serif',
          fontSize: '28px',
          fontStyle: 'bold',
          color: '#ffaaa0',
        })
        .setOrigin(0.5);

      const pts = this.add
        .text(0, -22, `${this.score}`, {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '44px',
          color: '#ffffff',
        })
        .setOrigin(0.5);

      const sub = this.add
        .text(0, 22, 'puntos', {
          fontFamily: '"Outfit", sans-serif',
          fontSize: '15px',
          color: '#8ab4d4',
        })
        .setOrigin(0.5);

      let bestLine = this.highScore > 0 ? `Récord: ${this.highScore}` : '';
      if (isNew) {
        bestLine = '¡Nuevo récord galáctico!';
      }

      const best = this.add
        .text(0, 58, bestLine, {
          fontFamily: '"Outfit", sans-serif',
          fontSize: '15px',
          color: isNew ? '#ffd27a' : '#6a8aaa',
        })
        .setOrigin(0.5);

      const again = this.add
        .text(0, 118, 'Toca o ESPACIO para volver a volar', {
          fontFamily: '"Outfit", sans-serif',
          fontSize: '16px',
          color: '#c8e8ff',
        })
        .setOrigin(0.5);

      if (isNew) {
        const badge = this.add
          .text(0, -118, '★ RÉCORD ★', {
            fontFamily: '"Outfit", sans-serif',
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#ffd27a',
          })
          .setOrigin(0.5);
        panel.add(badge);
        this.tweens.add({
          targets: badge,
          scale: { from: 1.15, to: 1 },
          alpha: { from: 0.6, to: 1 },
          duration: 600,
          ease: 'Elastic.easeOut',
        });
      }

      panel.add([msg, pts, sub, best, again]);

      this.tweens.add({
        targets: panel,
        scale: 1,
        alpha: 1,
        duration: 420,
        ease: 'Back.easeOut',
      });

      const restart = () => {
        AudioSynth.blip();
        this.scene.restart();
      };

      this.input.once('pointerdown', restart);
      this.input.keyboard.once('keydown-SPACE', restart);
      overlay.once('pointerdown', restart);
    });
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#0d0820',
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false,
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 480,
    height: 800,
    min: { width: 320, height: 480 },
    max: { width: 1080, height: 1920 },
  },
  scene: MainScene,
  pixelArt: false,
  antialias: true,
  roundPixels: false,
};

if (typeof Phaser !== 'undefined') {
  new Phaser.Game(config);
}
