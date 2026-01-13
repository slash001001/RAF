/* PreloadScene — loads assets, builds procedural textures, and shows start menu */
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  class PreloadScene extends Phaser.Scene {
    constructor() {
      super({ key: 'PreloadScene' });
    }

    preload() {
      // --- Loading UI
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;

      const bg = this.add.rectangle(w/2, h/2, w, h, 0x0b0f14).setDepth(0);
      bg.setScrollFactor(0);

      const barBack = this.add.rectangle(w/2, h*0.72, 520, 18, 0x1d2a35).setDepth(5);
      const barFill = this.add.rectangle(w/2 - 260, h*0.72, 0, 18, 0x2e86ab).setOrigin(0, 0.5).setDepth(6);

      const loadingText = this.add.text(w/2, h*0.66, 'Loading…', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '20px',
        color: '#F8E9D2'
      }).setOrigin(0.5).setDepth(6);

      this.load.on('progress', (p) => {
        barFill.width = Math.floor(520 * p);
      });

      // --- Assets
      // Spritesheets
      this.load.spritesheet('gmc', 'assets/sprites/chibi_gmc_8f.png', { frameWidth: 256, frameHeight: 256 });
      this.load.spritesheet('prado', 'assets/sprites/prado_chibi_8f.png', { frameWidth: 256, frameHeight: 256 });

      // SVG placeholders (optional)
      this.load.svg('svg_dog', 'assets/svg/dog.svg', { width: 80, height: 40 });
      this.load.svg('svg_camel', 'assets/svg/camel.svg', { width: 120, height: 70 });
      this.load.svg('svg_sign', 'assets/svg/sign.svg', { width: 200, height: 140 });
      this.load.svg('svg_kettle', 'assets/svg/kettle.svg', { width: 70, height: 70 });

      // Audio placeholders
      const sfx = [
        'engine_idle','engine_rev','nitro','skid','coin','checkpoint','kettle_spill','dog_bark',
        'sandstorm','sizzling','cheer','sheela_loop'
      ];
      for (const k of sfx) {
        this.load.audio(k, 'assets/sfx/' + k + '.mp3');
      }
    }

    create() {
      // --- Procedural textures (for physics + UI)
      this._createCoreTextures();

      // Particle system init
      Rafiah.Particles.init(this);

      // Define car animations (single-frame keys)
      this._defineCarAnims('gmc');
      this._defineCarAnims('prado');

      // Menu UI
      this._buildMenu();
    }

    _createCoreTextures() {
      // Wheel texture (used by physics wheels; hidden by default)
      const wheelKey = 'wheel';
      if (!this.textures.exists(wheelKey)) {
        const tex = this.textures.createCanvas(wheelKey, 80, 80);
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 80, 80);

        // tire
        ctx.fillStyle = '#1b1b1b';
        ctx.beginPath();
        ctx.arc(40, 40, 34, 0, Math.PI*2);
        ctx.fill();

        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.beginPath();
        ctx.arc(40, 40, 34, 0, Math.PI*2);
        ctx.stroke();

        // rim
        ctx.fillStyle = '#7a7a7a';
        ctx.beginPath();
        ctx.arc(40, 40, 18, 0, Math.PI*2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.beginPath();
        ctx.arc(40, 40, 18, 0, Math.PI*2);
        ctx.stroke();

        // spokes
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(40, 40);
          ctx.lineTo(40 + Math.cos(a) * 14, 40 + Math.sin(a) * 14);
          ctx.stroke();
        }

        tex.refresh();
      }

      // Coin texture
      const coinKey = 'coin';
      if (!this.textures.exists(coinKey)) {
        const tex = this.textures.createCanvas(coinKey, 44, 44);
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 44, 44);

        const g = ctx.createRadialGradient(16, 14, 4, 22, 22, 22);
        g.addColorStop(0, 'rgba(248,233,210,1)');
        g.addColorStop(0.5, 'rgba(244,194,122,1)');
        g.addColorStop(1, 'rgba(168,107,56,1)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(22, 22, 18, 0, Math.PI*2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(22, 22, 18, 0, Math.PI*2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(22, 22, 11, 0, Math.PI*2);
        ctx.stroke();

        tex.refresh();
      }

      // A tiny 1x1 pixel texture for convenience
      if (!this.textures.exists('px')) {
        const tex = this.textures.createCanvas('px', 2, 2);
        const ctx = tex.getContext();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 2, 2);
        tex.refresh();
      }

      // Noise texture for sandstorm overlay
      if (!this.textures.exists('noise256')) {
        const tex = this.textures.createCanvas('noise256', 256, 256);
        const ctx = tex.getContext();
        const imgData = ctx.createImageData(256, 256);
        for (let i = 0; i < imgData.data.length; i += 4) {
          const v = Math.floor(Math.random() * 255);
          imgData.data[i + 0] = v;
          imgData.data[i + 1] = v;
          imgData.data[i + 2] = v;
          imgData.data[i + 3] = Math.floor(Math.random() * 80);
        }
        ctx.putImageData(imgData, 0, 0);
        tex.refresh();
      }
    }

    _defineCarAnims(textureKey) {
      // Single-frame "animations" to satisfy state machine naming
      const keys = [
        { k: 'idle', f: 0 },
        { k: 'accel', f: 1 },
        { k: 'jump', f: 2 },
        { k: 'land', f: 3 },
        { k: 'drift', f: 4 },
        { k: 'brake', f: 5 },
        { k: 'bounce', f: 6 },
        { k: 'boost', f: 7 }
      ];

      for (const it of keys) {
        const animKey = textureKey + '_' + it.k;
        if (this.anims.exists(animKey)) continue;
        this.anims.create({
          key: animKey,
          frames: [{ key: textureKey, frame: it.f }],
          frameRate: 8,
          repeat: -1
        });
      }
    }

    _buildMenu() {
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;
      const t = (k) => Rafiah.I18N.t(k);

      // Background: warm gradient sky + dunes silhouette
      const sky = this._makeSky(w, h);
      sky.setDepth(1);

      const dunes = this.add.graphics().setDepth(2);
      dunes.fillStyle(0xA86B38, 0.45);
      dunes.beginPath();
      dunes.moveTo(0, h);
      dunes.quadraticCurveTo(w*0.25, h*0.64, w*0.55, h*0.78);
      dunes.quadraticCurveTo(w*0.78, h*0.86, w, h*0.75);
      dunes.lineTo(w, h);
      dunes.closePath();
      dunes.fillPath();

      // Title panel
      const panel = this._makePanel(w/2, h*0.42, 880, 360);
      panel.setDepth(10);

      const title = this.add.text(w/2, h*0.28, 'لعبة الرافعية — التطعيس', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '44px',
        color: '#0b0f14',
        fontStyle: 'bold'
      }).setOrigin(0.5).setDepth(12);

      const subtitle = this.add.text(w/2, h*0.34, 'Rafiah Dune Adventure', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '20px',
        color: '#1d2a35'
      }).setOrigin(0.5).setDepth(12);

      const version = this.add.text(w/2, h*0.62, 'الرافعي جديد ' + Rafiah.VERSION, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '16px',
        color: '#1d2a35'
      }).setOrigin(0.5).setDepth(12);

      // Vehicle preview
      const preview = this.add.sprite(w/2, h*0.46, (Rafiah.config.vehicle === 'prado') ? 'prado' : 'gmc', 0)
        .setScale(0.6)
        .setOrigin(0.5, 0.6)
        .setDepth(12);

      // Buttons row
      const startBtn = this._makeButton(w/2, h*0.54, 320, 68, t('menu.start'), () => {
        this._startGame();
      });

      // Language toggle
      const langBtn = this._makeSmallButton(w/2 - 250, h*0.54, 200, 56, (Rafiah.I18N.lang === 'ar') ? 'AR ✓' : 'EN ✓', () => {
        Rafiah.I18N.setLang(Rafiah.I18N.lang === 'ar' ? 'en' : 'ar');
        // Persist + rebuild menu to reflect
        this.scene.restart();
      });

      // Mode toggle (FamilySafe / ArcadeCartoon)
      const modeLabel = Rafiah.config.mode.familySafe ? t('menu.family') : t('menu.arcade');
      const modeBtn = this._makeSmallButton(w/2 + 250, h*0.54, 200, 56, modeLabel, () => {
        const nowFamily = !!Rafiah.config.mode.familySafe;
        Rafiah.config.mode.familySafe = !nowFamily;
        Rafiah.config.mode.arcadeCartoon = nowFamily;
        Rafiah.Storage.set('rafiah_mode', Rafiah.config.mode);
        this.scene.restart();
      });

      // Vehicle toggle (Prado locked until first finish)
      const vehicleBtn = this._makeSmallButton(w/2, h*0.70, 520, 56, this._vehicleLabel(), () => {
        const canPrado = !!Rafiah.unlockedPrado;
        if (!canPrado) return;
        Rafiah.config.vehicle = (Rafiah.config.vehicle === 'gmc') ? 'prado' : 'gmc';
        Rafiah.Storage.set('rafiah_vehicle', Rafiah.config.vehicle);
        this.scene.restart();
      });

      // Hint text
      const hint = this.add.text(w/2, h*0.78,
        Rafiah.I18N.lang === 'ar'
          ? 'التحكم: ↑ دعس | ↓ فرامل | ← → توازن | Shift نايترو | Space هاند بريك | P توقف'
          : 'Controls: Up throttle | Down brake | Left/Right tilt | Shift nitro | Space handbrake | P pause',
        {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '16px',
          color: '#1d2a35',
          align: 'center'
        }).setOrigin(0.5).setDepth(12);

      // Keep updated preview if vehicle changes (restart already does)
      preview.play((Rafiah.config.vehicle === 'prado' ? 'prado_idle' : 'gmc_idle'));
    }

    _vehicleLabel() {
      const t = (k) => Rafiah.I18N.t(k);
      if (!Rafiah.unlockedPrado) return t('menu.vehicle') + ': ' + t('menu.vehicle.gmc') + ' — ' + t('menu.vehicle.locked') + ' (Prado)';
      return t('menu.vehicle') + ': ' + (Rafiah.config.vehicle === 'prado' ? t('menu.vehicle.prado') : t('menu.vehicle.gmc')) + ' (tap)';
    }

    _makeSky(w, h) {
      const key = 'menu_sky';
      if (!this.textures.exists(key)) {
        const tex = this.textures.createCanvas(key, w, h);
        const ctx = tex.getContext();

        const grd = ctx.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, '#FAD97C');
        grd.addColorStop(0.55, '#F8E9D2');
        grd.addColorStop(1, '#E7C590');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, w, h);

        // Sun
        ctx.fillStyle = 'rgba(248,233,210,0.85)';
        ctx.beginPath();
        ctx.arc(w*0.78, h*0.22, 70, 0, Math.PI*2);
        ctx.fill();

        // Subtle vignette
        ctx.fillStyle = 'rgba(11,15,20,0.08)';
        ctx.fillRect(0, 0, w, h);

        tex.refresh();
      }
      return this.add.image(w/2, h/2, key).setScrollFactor(0);
    }

    _makePanel(x, y, w, h) {
      const g = this.add.graphics().setScrollFactor(0);
      g.fillStyle(0xF8E9D2, 0.92);
      g.lineStyle(6, 0x000000, 0.6);
      g.fillRoundedRect(x - w/2, y - h/2, w, h, 24);
      g.strokeRoundedRect(x - w/2, y - h/2, w, h, 24);

      // soft inner shadow
      g.fillStyle(0x000000, 0.05);
      g.fillRoundedRect(x - w/2 + 10, y - h/2 + 10, w - 20, h - 20, 18);
      return g;
    }

    _makeButton(x, y, w, h, label, onClick) {
      const container = this.add.container(x, y).setScrollFactor(0).setDepth(20);

      const g = this.add.graphics();
      g.fillStyle(0x2E86AB, 1);
      g.lineStyle(6, 0x000000, 0.65);
      g.fillRoundedRect(-w/2, -h/2, w, h, 20);
      g.strokeRoundedRect(-w/2, -h/2, w, h, 20);

      const txt = this.add.text(0, 0, label, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '24px',
        color: '#F8E9D2',
        fontStyle: 'bold'
      }).setOrigin(0.5);

      container.add([g, txt]);

      const hit = new Phaser.Geom.Rectangle(-w/2, -h/2, w, h);
      container.setSize(w, h);
      container.setInteractive(hit, Phaser.Geom.Rectangle.Contains);

      container.on('pointerdown', () => {
        this.cameras.main.flash(120, 46, 134, 171);
        onClick();
      });

      return container;
    }

    _makeSmallButton(x, y, w, h, label, onClick) {
      const container = this.add.container(x, y).setScrollFactor(0).setDepth(20);

      const g = this.add.graphics();
      g.fillStyle(0x1D2A35, 0.86);
      g.lineStyle(5, 0x000000, 0.5);
      g.fillRoundedRect(-w/2, -h/2, w, h, 18);
      g.strokeRoundedRect(-w/2, -h/2, w, h, 18);

      const txt = this.add.text(0, 0, label, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '18px',
        color: '#F8E9D2'
      }).setOrigin(0.5);

      container.add([g, txt]);

      const hit = new Phaser.Geom.Rectangle(-w/2, -h/2, w, h);
      container.setSize(w, h);
      container.setInteractive(hit, Phaser.Geom.Rectangle.Contains);

      container.on('pointerdown', () => {
        onClick();
      });

      return container;
    }

    _startGame() {
      // Audio init on first interaction
      Rafiah.Audio.init(this);
      Rafiah.Audio.setMuted(false);
      if (Rafiah.config.audio.music) Rafiah.Audio.startMusic();
      Rafiah.Audio.startEngine();

      // Start scenes
      this.scene.start('LevelScene');
      this.scene.launch('UIScene');
    }
  }

  Rafiah.PreloadScene = PreloadScene;
})();
