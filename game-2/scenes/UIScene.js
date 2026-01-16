/* UIScene — HUD, mobile controls, pause/settings, toasts, finish popup */
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  class UIScene extends Phaser.Scene {
    constructor() {
      super({ key: 'UIScene' });

      this.hud = null;
      this.pauseUI = null;
      this.toastLayer = null;

      this.speedText = null;
      this.scoreText = null;
      this.comboText = null;

      this.nitroG = null;
      this.nitroValue = 1;
      this.nitroState = 'ready';

      this.progressG = null;
      this.progressValue = 0;

      this._nitroPulseTimer = 0;

      this.kettleIcon = null;

      this.paused = false;
      this.finishShown = false;
    }

    create() {
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;

      this.finishShown = false;
      this.paused = false;

      // HUD container
      this.hud = this.add.container(0, 0).setDepth(300).setScrollFactor(0);

      // Panels
      const leftPanel = this._panel(18, 18, 260, 96);
      const rightPanel = this._panel(w - 18 - 260, 18, 260, 96);

      this.hud.add([leftPanel, rightPanel]);

      // Text styles
      const labelStyle = {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '14px',
        color: '#F8E9D2'
      };
      const valueStyle = {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '22px',
        color: '#F8E9D2',
        fontStyle: 'bold'
      };

      // Speed + nitro on left
      this.hud.add(this.add.text(34, 28, Rafiah.I18N.t('hud.speed'), labelStyle).setDepth(301));
      this.speedText = this.add.text(34, 46, '0 km/h', valueStyle).setDepth(301);
      this.hud.add(this.speedText);

      this.hud.add(this.add.text(34, 74, Rafiah.I18N.t('hud.nitro'), labelStyle).setDepth(301));
      this.nitroG = this.add.graphics().setDepth(301);
      this.hud.add(this.nitroG);
      this._drawNitroBar(34, 92, 200, 12, 1, 'ready');

      // Score + combo on right
      this.hud.add(this.add.text(w - 34, 28, Rafiah.I18N.t('hud.score'), labelStyle).setOrigin(1, 0).setDepth(301));
      this.scoreText = this.add.text(w - 34, 46, '0', valueStyle).setOrigin(1, 0).setDepth(301);
      this.hud.add(this.scoreText);

      this.hud.add(this.add.text(w - 34, 74, Rafiah.I18N.t('hud.combo'), labelStyle).setOrigin(1, 0).setDepth(301));
      this.comboText = this.add.text(w - 34, 92, '0', valueStyle).setOrigin(1, 1).setDepth(301);
      this.hud.add(this.comboText);

      // Kettle icon bottom-center (shakes on spill)
      this.kettleIcon = this.add.image(w/2, h - 60, 'svg_kettle').setDepth(301).setScrollFactor(0);
      this.kettleIcon.setScale(0.55);
      this.kettleIcon.setAlpha(0.85);

      // Pause button (top-center)
      this.pauseBtn = this._iconButton(w/2, 54, 54, '⏸', () => this.togglePause());
      this.hud.add(this.pauseBtn);

      // Progress bar (top-center) — distance to camp / finish
      this.progressG = this.add.graphics().setDepth(301).setScrollFactor(0);
      this.hud.add(this.progressG);
      this._drawProgressBar(0);

      // Toast layer (moved down a bit so it doesn't overlap the progress bar)
      this.toastLayer = this.add.container(w/2, 148).setDepth(400).setScrollFactor(0);

      // Pause menu overlay (hidden)
      this.pauseUI = this._buildPauseMenu();
      this.pauseUI.setVisible(false);

      // Mobile controls
      if (Rafiah.config.mobile && Rafiah.config.mobile.buttons) {
        const shouldShow = Rafiah.Utils.isTouchDevice() || window.innerWidth < 900;
        if (shouldShow) this._createMobileButtons();
      }

      // Hook LevelScene events
      this._hookLevelEvents();

      // Pause hotkey (P)
      this.keyP = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P);

      // Reduced motion toggle key (M) optional
      this.keyM = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M);
    }

    _hookLevelEvents() {
      const level = this.scene.get('LevelScene');
      if (!level) return;

      level.events.on('hud', (d) => {
        if (d.kmh !== undefined) this.speedText.setText(Math.max(0, Math.round(d.kmh)) + ' km/h');
        if (d.score !== undefined) this.scoreText.setText(String(d.score));
        if (d.combo !== undefined) this.comboText.setText(String(d.combo));
        if (d.nitro) {
          this.nitroValue = d.nitro.value;
          this.nitroState = d.nitro.state;
          this._drawNitroBar(34, 92, 200, 12, this.nitroValue, this.nitroState);
        }

        if (typeof d.progress === 'number') {
          this.progressValue = d.progress;
          this._drawProgressBar(this.progressValue);
        }
      });

      level.events.on('score', (d) => {
        if (d && typeof d.score === 'number') this.scoreText.setText(String(d.score));
      });

      level.events.on('combo', (d) => {
        if (d && typeof d.combo === 'number') this.comboText.setText(String(d.combo));
      });

      level.events.on('toast', (d) => {
        if (d && d.text) this.showToast(d.text);
      });

      level.events.on('kettle', () => {
        this._shakeKettle();
      });

      level.events.on('finish', (d) => {
        this._showFinish(d);
      });
    }

    _panel(x, y, w, h) {
      const g = this.add.graphics().setScrollFactor(0).setDepth(300);
      g.fillStyle(0x1D2A35, 0.72);
      g.lineStyle(4, 0x000000, 0.55);
      g.fillRoundedRect(x, y, w, h, 18);
      g.strokeRoundedRect(x, y, w, h, 18);
      return g;
    }

    _iconButton(x, y, size, label, onClick) {
      const c = this.add.container(x, y).setScrollFactor(0).setDepth(310);
      const g = this.add.graphics();
      g.fillStyle(0x1D2A35, 0.72);
      g.lineStyle(4, 0x000000, 0.55);
      g.fillRoundedRect(-size/2, -size/2, size, size, 14);
      g.strokeRoundedRect(-size/2, -size/2, size, size, 14);

      const t = this.add.text(0, 1, label, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '28px',
        color: '#F8E9D2'
      }).setOrigin(0.5);

      c.add([g, t]);

      const hit = new Phaser.Geom.Rectangle(-size/2, -size/2, size, size);
      c.setSize(size, size);
      c.setInteractive(hit, Phaser.Geom.Rectangle.Contains);
      c.on('pointerdown', () => onClick());
      return c;
    }

    _drawNitroBar(x, y, w, h, value, state) {
      if (!this.nitroG) return;
      this.nitroG.clear();

      const v = Rafiah.Utils.clamp(value, 0, 1);

      // Glow when ready
      if (state === 'ready' && v > 0.999) {
        const pulse = 0.18 + 0.10 * Math.sin(this.time.now * 0.008);
        this.nitroG.fillStyle(0x2E86AB, pulse);
        this.nitroG.fillRoundedRect(x - 6, y - h - 6, w + 12, h + 12, 10);
      }

      // background
      this.nitroG.fillStyle(0x0b0f14, 0.55);
      this.nitroG.fillRoundedRect(x, y - h, w, h, 6);

      // fill
      const fillW = Math.floor(w * v);

      let color = 0x2E86AB; // ready
      if (state === 'active') color = 0xF4C27A;
      if (state === 'cooldown') color = 0xA86B38;

      this.nitroG.fillStyle(color, 0.95);
      this.nitroG.fillRoundedRect(x, y - h, fillW, h, 6);

      // Subtle highlight for “modern flat” look
      this.nitroG.fillStyle(0xF8E9D2, 0.18);
      this.nitroG.fillRoundedRect(x + 2, y - h + 2, Math.max(0, fillW - 4), 3, 3);

      // outline
      this.nitroG.lineStyle(3, 0x000000, 0.55);
      this.nitroG.strokeRoundedRect(x, y - h, w, h, 6);
    }

    _drawProgressBar(progress) {
      if (!this.progressG) return;

      const camW = this.cameras.main.width;
      const barW = 360;
      const barH = 14;
      const x = camW / 2;
      const y = 100;
      const left = x - barW / 2;

      const v = Rafiah.Utils.clamp(progress, 0, 1);
      const fillW = Math.floor(barW * v);

      this.progressG.clear();

      // Back plate
      this.progressG.fillStyle(0x1D2A35, 0.55);
      this.progressG.lineStyle(3, 0x000000, 0.55);
      this.progressG.fillRoundedRect(left, y, barW, barH, 9);
      this.progressG.strokeRoundedRect(left, y, barW, barH, 9);

      // Fill
      this.progressG.fillStyle(0xF4C27A, 0.85);
      this.progressG.fillRoundedRect(left, y, fillW, barH, 9);

      // Checkpoint markers
      const finishX = (Rafiah.level && Rafiah.level.finish && Rafiah.level.finish.x) ? Rafiah.level.finish.x : 1;
      const cps = (Rafiah.level && Array.isArray(Rafiah.level.checkpoints)) ? Rafiah.level.checkpoints : [];
      for (const cp of cps) {
        const t = Rafiah.Utils.clamp(cp / finishX, 0, 1);
        const mx = left + barW * t;
        this.progressG.fillStyle(0xF8E9D2, 0.85);
        this.progressG.fillRoundedRect(mx - 2, y - 4, 4, barH + 8, 2);
        this.progressG.lineStyle(2, 0x000000, 0.35);
        this.progressG.strokeRoundedRect(mx - 2, y - 4, 4, barH + 8, 2);
      }

      // Finish marker
      this.progressG.fillStyle(0xF8E9D2, 0.95);
      this.progressG.fillCircle(left + barW, y + barH / 2, 7);
      this.progressG.lineStyle(3, 0x000000, 0.45);
      this.progressG.strokeCircle(left + barW, y + barH / 2, 7);

      // Car marker
      this.progressG.fillStyle(0x2E86AB, 0.95);
      this.progressG.fillCircle(left + fillW, y + barH / 2, 6);
      this.progressG.lineStyle(3, 0x000000, 0.45);
      this.progressG.strokeCircle(left + fillW, y + barH / 2, 6);
    }

    _buildPauseMenu() {
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;

      const overlay = this.add.container(0, 0).setDepth(500).setScrollFactor(0);

      const dim = this.add.rectangle(w/2, h/2, w, h, 0x000000, 0.55);
      overlay.add(dim);

      const panelW = 620;
      const panelH = 420;
      const panelX = w/2;
      const panelY = h/2;

      const panel = this.add.graphics();
      panel.fillStyle(0xF8E9D2, 0.95);
      panel.lineStyle(6, 0x000000, 0.6);
      panel.fillRoundedRect(panelX - panelW/2, panelY - panelH/2, panelW, panelH, 22);
      panel.strokeRoundedRect(panelX - panelW/2, panelY - panelH/2, panelW, panelH, 22);
      overlay.add(panel);

      const title = this.add.text(panelX, panelY - panelH/2 + 34, Rafiah.I18N.t('ui.pause'), {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '28px',
        color: '#1D2A35',
        fontStyle: 'bold'
      }).setOrigin(0.5);
      overlay.add(title);

      const makeBtn = (yy, label, fn, wide=false) => {
        const bw = wide ? 460 : 220;
        const bh = 54;
        const bx = panelX;
        const by = yy;

        const c = this.add.container(bx, by);
        const g = this.add.graphics();
        g.fillStyle(0x1D2A35, 0.86);
        g.lineStyle(5, 0x000000, 0.5);
        g.fillRoundedRect(-bw/2, -bh/2, bw, bh, 16);
        g.strokeRoundedRect(-bw/2, -bh/2, bw, bh, 16);

        const t = this.add.text(0, 0, label, {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '18px',
          color: '#F8E9D2'
        }).setOrigin(0.5);

        c.add([g, t]);
        c.setSize(bw, bh);
        c.setInteractive(new Phaser.Geom.Rectangle(-bw/2, -bh/2, bw, bh), Phaser.Geom.Rectangle.Contains);
        c.on('pointerdown', () => fn());
        overlay.add(c);
        return { c, t };
      };

      const y0 = panelY - 110;

      const resumeBtn = makeBtn(y0, Rafiah.I18N.t('menu.resume'), () => this.togglePause());
      const restartBtn = makeBtn(y0 + 70, Rafiah.I18N.t('menu.restart'), () => this.restartLevel());

      // Audio toggles
      const audioLabel = () => `${Rafiah.I18N.t('menu.audio')}: ${Rafiah.Audio.music ? Rafiah.I18N.t('ui.on') : Rafiah.I18N.t('ui.off')} / ${Rafiah.Audio.sfx ? Rafiah.I18N.t('ui.on') : Rafiah.I18N.t('ui.off')}`;
      const audioBtn = makeBtn(y0 + 150, audioLabel(), () => {
        Rafiah.Audio.setMusicEnabled(!Rafiah.Audio.music);
        Rafiah.Audio.setSfxEnabled(!Rafiah.Audio.sfx);
        audioBtn.t.setText(audioLabel());
      }, true);

      // Language toggle
      const langLabel = () => `${Rafiah.I18N.t('menu.language')}: ${Rafiah.I18N.lang.toUpperCase()}`;
      const langBtn = makeBtn(y0 + 220, langLabel(), () => {
        Rafiah.I18N.setLang(Rafiah.I18N.lang === 'ar' ? 'en' : 'ar');
        // Restart full game to re-bind texts cleanly
        this.scene.stop('LevelScene');
        this.scene.stop('UIScene');
        this.scene.start('PreloadScene');
      }, true);

      // Mode toggle
      const modeLabel = () => `${Rafiah.I18N.t('menu.mode')}: ${Rafiah.config.mode.familySafe ? Rafiah.I18N.t('menu.family') : Rafiah.I18N.t('menu.arcade')}`;
      const modeBtn = makeBtn(y0 + 290, modeLabel(), () => {
        const nowFamily = !!Rafiah.config.mode.familySafe;
        Rafiah.config.mode.familySafe = !nowFamily;
        Rafiah.config.mode.arcadeCartoon = nowFamily;
        Rafiah.Storage.set('rafiah_mode', Rafiah.config.mode);
        modeBtn.t.setText(modeLabel());
      }, true);

      // Reduced motion toggle (accessibility)
      const motionLabel = () => `${Rafiah.I18N.t('menu.reduced_motion')}: ${Rafiah.reducedMotion ? Rafiah.I18N.t('ui.on') : Rafiah.I18N.t('ui.off')}`;
      const motionBtn = makeBtn(y0 + 360, motionLabel(), () => {
        Rafiah.reducedMotion = !Rafiah.reducedMotion;
        Rafiah.Storage.set('rafiah_reduced_motion', Rafiah.reducedMotion);
        motionBtn.t.setText(motionLabel());
        // Apply immediately
        const level = this.scene.get('LevelScene');
        if (level && level._applyReducedMotion) level._applyReducedMotion();
      }, true);

      return overlay;
    }

    _createMobileButtons() {
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;
      const size = 96;
      const gap = 16;
      const alpha = 0.85;

      const make = (x, y, label, onDown, onUp) => {
        const c = this.add.container(x, y).setDepth(320).setScrollFactor(0);

        const g = this.add.graphics();
        g.fillStyle(0x1D2A35, alpha);
        g.lineStyle(5, 0x000000, 0.55);
        g.fillRoundedRect(-size/2, -size/2, size, size, 20);
        g.strokeRoundedRect(-size/2, -size/2, size, size, 20);

        const t = this.add.text(0, 2, label, {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '34px',
          color: '#F8E9D2'
        }).setOrigin(0.5);

        c.add([g, t]);
        c.setSize(size, size);
        c.setInteractive(new Phaser.Geom.Rectangle(-size/2, -size/2, size, size), Phaser.Geom.Rectangle.Contains);

        c.on('pointerdown', (p) => { onDown(p); });
        c.on('pointerup', (p) => { onUp(p); });
        c.on('pointerout', (p) => { onUp(p); });
        return c;
      };

      const M = Rafiah.Input.mobile;

      // Left cluster (bottom-left): left, right
      const leftX = 16 + size/2;
      const y = h - 16 - size/2;
      const rightX = leftX + size + gap;

      make(leftX, y, '←', () => { M.left = true; }, () => { M.left = false; });
      make(rightX, y, '→', () => { M.right = true; }, () => { M.right = false; });

      // Right cluster (bottom-right): brake (down/handbrake), nitro
      const brakeX = w - 16 - size/2;
      const brakeY = h - 16 - size/2;
      const nitroY = brakeY - size - gap;

      make(brakeX, brakeY, '⏹', () => { M.down = true; M.handbrake = true; }, () => { M.down = false; M.handbrake = false; });
      make(brakeX, nitroY, '⚡', () => { M.nitro = true; }, () => { M.nitro = false; });

      // Throttle tap anywhere on right side (optional)
      const throttleZone = this.add.zone(w * 0.75, h * 0.55, w * 0.5, h).setDepth(310).setScrollFactor(0);
      throttleZone.setInteractive();
      throttleZone.on('pointerdown', () => { M.up = true; });
      throttleZone.on('pointerup', () => { M.up = false; });
      throttleZone.on('pointerout', () => { M.up = false; });

      // Clear all on global pointerup (safety)
      this.input.on('pointerup', () => {
        M.left = M.right = M.up = M.down = M.nitro = M.handbrake = false;
      });
    }

    showToast(text) {
      if (!this.toastLayer) return;
      const t = this.add.text(0, 0, text, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '20px',
        color: '#0b0f14',
        backgroundColor: 'rgba(248,233,210,0.92)',
        padding: { left: 16, right: 16, top: 10, bottom: 10 },
        align: 'center'
      }).setOrigin(0.5);

      // Rounded background imitation: use shadow + alpha
      t.setShadow(0, 3, 'rgba(0,0,0,0.35)', 6, false, true);

      // Push existing toasts up
      for (const obj of this.toastLayer.list) {
        this.tweens.add({ targets: obj, y: obj.y - 36, duration: 140, ease: 'Quad.Out' });
      }

      this.toastLayer.add(t);

      t.setAlpha(0);
      t.y = 0;

      this.tweens.add({
        targets: t,
        alpha: 1,
        y: -10,
        duration: 180,
        ease: 'Quad.Out'
      });

      this.tweens.add({
        targets: t,
        alpha: 0,
        y: -40,
        delay: 1200,
        duration: 260,
        ease: 'Quad.In',
        onComplete: () => {
          t.destroy();
        }
      });
    }

    _shakeKettle() {
      if (!this.kettleIcon) return;
      if (Rafiah.reducedMotion) return;

      this.tweens.add({
        targets: this.kettleIcon,
        angle: { from: -10, to: 10 },
        duration: 70,
        yoyo: true,
        repeat: 5,
        onComplete: () => this.kettleIcon.setAngle(0)
      });
    }

    togglePause() {
      if (this.finishShown) return;

      this.paused = !this.paused;
      this.pauseUI.setVisible(this.paused);

      if (this.paused) {
        this.scene.pause('LevelScene');
      } else {
        this.scene.resume('LevelScene');
      }
    }

    restartLevel() {
      // Stop and restart both scenes cleanly (avoids dangling event listeners)
      this.scene.stop('LevelScene');
      this.scene.stop('UIScene');
      this.scene.start('LevelScene');
      this.scene.launch('UIScene');
    }

    _showFinish(data) {
      if (this.finishShown) return;
      this.finishShown = true;

      const w = this.cameras.main.width;
      const h = this.cameras.main.height;

      const overlay = this.add.container(0, 0).setDepth(600).setScrollFactor(0);

      const dim = this.add.rectangle(w/2, h/2, w, h, 0x000000, 0.55);
      overlay.add(dim);

      const panelW = 760;
      const panelH = 360;
      const panel = this.add.graphics();
      panel.fillStyle(0xF8E9D2, 0.96);
      panel.lineStyle(6, 0x000000, 0.6);
      panel.fillRoundedRect(w/2 - panelW/2, h/2 - panelH/2, panelW, panelH, 24);
      panel.strokeRoundedRect(w/2 - panelW/2, h/2 - panelH/2, panelW, panelH, 24);
      overlay.add(panel);

      const title = this.add.text(w/2, h/2 - 120, Rafiah.I18N.t('finish.text'), {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '46px',
        color: '#1D2A35',
        fontStyle: 'bold'
      }).setOrigin(0.5);
      overlay.add(title);

      const score = (data && typeof data.score === 'number') ? data.score : 0;
      const rank = (data && data.rank) ? data.rank : 'C';

      const scoreLine = this.add.text(w/2, h/2 - 40, `${Rafiah.I18N.t('hud.score')}: ${score}`, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '26px',
        color: '#1D2A35'
      }).setOrigin(0.5);
      overlay.add(scoreLine);

      const rankLine = this.add.text(w/2, h/2 + 6, `${Rafiah.I18N.t('finish.rank')}: ${rank}`, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '30px',
        color: '#2E86AB',
        fontStyle: 'bold'
      }).setOrigin(0.5);
      overlay.add(rankLine);

      // Restart button
      const btn = this._finishButton(w/2, h/2 + 120, 340, 64,
        (Rafiah.I18N.lang === 'ar') ? 'طلعنا مرة ثانية' : 'Run again',
        () => this.restartLevel()
      );
      overlay.add(btn);
    }

    _finishButton(x, y, w, h, label, fn) {
      const c = this.add.container(x, y);
      const g = this.add.graphics();
      g.fillStyle(0x2E86AB, 1);
      g.lineStyle(6, 0x000000, 0.65);
      g.fillRoundedRect(-w/2, -h/2, w, h, 20);
      g.strokeRoundedRect(-w/2, -h/2, w, h, 20);

      const t = this.add.text(0, 0, label, {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '22px',
        color: '#F8E9D2',
        fontStyle: 'bold'
      }).setOrigin(0.5);

      c.add([g, t]);
      c.setSize(w, h);
      c.setInteractive(new Phaser.Geom.Rectangle(-w/2, -h/2, w, h), Phaser.Geom.Rectangle.Contains);
      c.on('pointerdown', () => fn());
      return c;
    }

    update(time, delta) {
      if (Phaser.Input.Keyboard.JustDown(this.keyP)) {
        this.togglePause();
      }

      // Accessibility quick toggle (M)
      if (Phaser.Input.Keyboard.JustDown(this.keyM)) {
        Rafiah.reducedMotion = !Rafiah.reducedMotion;
        Rafiah.Storage.set('rafiah_reduced_motion', Rafiah.reducedMotion);
        this.showToast(Rafiah.reducedMotion ? Rafiah.I18N.t('toast.motion_on') : Rafiah.I18N.t('toast.motion_off'));
        const level = this.scene.get('LevelScene');
        if (level && level._applyReducedMotion) level._applyReducedMotion();
      }

      // Nitro ready pulse (cheap redraw at ~25 FPS)
      this._nitroPulseTimer += (delta || 16);
      if (this._nitroPulseTimer >= 40) {
        this._nitroPulseTimer = 0;
        if (this.nitroState === 'ready' && this.nitroValue > 0.999) {
          this._drawNitroBar(34, 92, 200, 12, this.nitroValue, this.nitroState);
        }
      }
    }
  }

  Rafiah.UIScene = UIScene;
})();
