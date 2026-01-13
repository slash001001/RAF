/* LevelScene — single Rafiah dunes level (Matter physics + procedural parallax) */
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  class LevelScene extends Phaser.Scene {
    constructor() {
      super({ key: 'LevelScene' });

      this.worldW = 2800;
      this.worldH = 720;

      this.score = 0;
      this.comboStep = 0;
      this.lastCleanLandingAt = 0;

      this.checkpointIndex = -1;
      this.checkpointPos = { x: 60, y: 340 };

      this.wheelContacts = { L: 0, R: 0 };

      this.foodUsed = {};
      this.storm = {
        enabled: true,
        active: false,
        windX: 0,
        startedAt: 0,
        endsAt: 0,
        delayMs: 0,
        durationMs: 4000,
        survived: true
      };

      this.flipTimerMs = 0;
      this.finished = false;
      this.crashCooldownMs = 0;

      // HUD throttle update throttling
      this._hudTimer = 0;
    }

    create() {
      // Reset state if restarted
      this.score = 0;
      this.comboStep = 0;
      this.lastCleanLandingAt = 0;
      this.foodUsed = {};
      this.finished = false;
      this.flipTimerMs = 0;
      this.crashCooldownMs = 0;

      const level = Rafiah.level;
      const cfg = Rafiah.config;

      // World bounds
      this.matter.world.setBounds(0, 0, this.worldW, this.worldH + 260, 64, true, true, false, true);

      // Procedural parallax background
      this._createParallax();

      // Terrain visuals + physics
      const terrainSamples = Rafiah.Utils.buildTerrainSamples(level.terrain, 28);
      this.terrainSamples = terrainSamples;

      this._createGroundVisual(terrainSamples, level.softSand);
      this._createGroundPhysics(terrainSamples, level.softSand);

      // Spawn car
      const spawn = level.spawn || { x: 60, y: 340 };
      this.checkpointPos = { x: spawn.x, y: spawn.y };
      this.checkpointIndex = -1;

      this.car = Rafiah.Physics.createCar(this, spawn.x, spawn.y, cfg.vehicle || spawn.vehicle || 'gmc');

      // Camera follow + deadzone
      const cam = this.cameras.main;
      cam.setBounds(0, 0, this.worldW, this.worldH);
      cam.startFollow(this.car.body, true, 0.08, 0.08);
      cam.setDeadzone(220, 160);

      // Input setup
      this._setupKeys();

      // Entities
      this._spawnCoins(level.coins || []);
      this._spawnSigns(level.signs || []);
      this._spawnFoodSpots(level.food_spots || []);
      this._spawnCheckpoints(level.checkpoints || []);
      this._spawnFinish(level.finish);

      this._spawnDogs(level.dogs || []);
      this._spawnCamels(level.camels || []);

      // Sandstorm director
      this._setupSandstorm(level.sandstorm || cfg.sandstorm);

      // Collisions
      this._setupCollisions();

      // Engine sound baseline
      Rafiah.Audio.init(this);
      Rafiah.Audio.startEngine();

      // First toast hint (optional)
      this.events.emit('toast', { text: (Rafiah.I18N.lang === 'ar') ? 'الرافعية… شد الحيل 😄' : 'Rafiah dunes… go!' });

      // Reduced motion
      this._applyReducedMotion();
    }

    _applyReducedMotion() {
      if (Rafiah.reducedMotion) {
        this.cameras.main.setLerp(0.06, 0.06);
      } else {
        this.cameras.main.setLerp(0.08, 0.08);
      }
    }

    _setupKeys() {
      const input = this.input.keyboard;
      this.keys = input.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        shift: Phaser.Input.Keyboard.KeyCodes.SHIFT,
        space: Phaser.Input.Keyboard.KeyCodes.SPACE,
        p: Phaser.Input.Keyboard.KeyCodes.P,
        w: Phaser.Input.Keyboard.KeyCodes.W,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        s: Phaser.Input.Keyboard.KeyCodes.S,
        d: Phaser.Input.Keyboard.KeyCodes.D
      });
    }

    _createParallax() {
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;

      // Sky gradient texture
      if (!this.textures.exists('sky_grad')) {
        const tex = this.textures.createCanvas('sky_grad', w, h);
        const ctx = tex.getContext();
        const grd = ctx.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, '#FAD97C');
        grd.addColorStop(0.55, '#F8E9D2');
        grd.addColorStop(1, '#E7C590');
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, w, h);

        // Sun glow
        const sunX = w * 0.82;
        const sunY = h * 0.2;
        const rg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 220);
        rg.addColorStop(0, 'rgba(248,233,210,0.95)');
        rg.addColorStop(0.35, 'rgba(248,233,210,0.25)');
        rg.addColorStop(1, 'rgba(248,233,210,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 220, 0, Math.PI*2);
        ctx.fill();

        tex.refresh();
      }

      // Pattern layers
      this._ensurePattern('mount_pat', 1024, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(168,107,56,0.25)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.quadraticCurveTo(W*0.25, H*0.45, W*0.5, H*0.72);
        ctx.quadraticCurveTo(W*0.75, H*0.95, W, H*0.6);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      });

      this._ensurePattern('mid_dunes_pat', 1024, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(231,197,144,0.45)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.quadraticCurveTo(W*0.2, H*0.6, W*0.45, H*0.74);
        ctx.quadraticCurveTo(W*0.75, H*0.9, W, H*0.7);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        // crest highlight
        ctx.strokeStyle = 'rgba(248,233,210,0.35)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, H*0.82);
        ctx.quadraticCurveTo(W*0.2, H*0.6, W*0.45, H*0.74);
        ctx.quadraticCurveTo(W*0.75, H*0.9, W, H*0.7);
        ctx.stroke();
      });

      this._ensurePattern('near_rocks_pat', 1024, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        // sparse rocks / shrubs
        for (let i = 0; i < 18; i++) {
          const x = Math.random() * W;
          const y = H*0.6 + Math.random() * H*0.35;
          const r = 8 + Math.random()*18;
          ctx.fillStyle = 'rgba(168,107,56,0.35)';
          ctx.beginPath();
          ctx.ellipse(x, y, r*1.2, r, 0, 0, Math.PI*2);
          ctx.fill();
        }
      });

      // Create layers (fixed to camera, we shift tilePosition for parallax)
      this.sky = this.add.image(w/2, h/2, 'sky_grad').setScrollFactor(0).setDepth(-30);

      this.mount = this.add.tileSprite(w/2, h*0.38, w, 320, 'mount_pat').setScrollFactor(0).setDepth(-20);
      this.mids = this.add.tileSprite(w/2, h*0.52, w, 320, 'mid_dunes_pat').setScrollFactor(0).setDepth(-10);
      this.near = this.add.tileSprite(w/2, h*0.66, w, 320, 'near_rocks_pat').setScrollFactor(0).setDepth(-5);

      // Heat haze overlay (subtle)
      this.haze = this.add.tileSprite(w/2, h/2, w, h, 'noise256')
        .setScrollFactor(0)
        .setAlpha(0.06)
        .setDepth(-1);
      this.haze.blendMode = Phaser.BlendModes.SCREEN;
    }

    _ensurePattern(key, w, h, drawFn) {
      if (this.textures.exists(key)) return;
      const tex = this.textures.createCanvas(key, w, h);
      const ctx = tex.getContext();
      drawFn(ctx, w, h);
      tex.refresh();
    }

    _createGroundVisual(samples, softSandZones) {
      // Large ground texture (world width x screen height)
      const key = 'ground_tex';
      if (!this.textures.exists(key)) {
        const tex = this.textures.createCanvas(key, this.worldW, this.worldH);
        const ctx = tex.getContext();

        // Base sand fill
        ctx.fillStyle = '#E7C590';
        ctx.fillRect(0, 0, this.worldW, this.worldH);

        // Build top path
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
        ctx.lineTo(this.worldW, this.worldH);
        ctx.lineTo(0, this.worldH);
        ctx.closePath();

        // Ground fill
        ctx.fillStyle = '#E7C590';
        ctx.fill();

        // Crest highlight + shadow
        ctx.lineWidth = 10;
        ctx.strokeStyle = 'rgba(248,233,210,0.55)';
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y - 2);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y - 2);
        ctx.stroke();

        ctx.lineWidth = 14;
        ctx.strokeStyle = 'rgba(168,107,56,0.20)';
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y + 10);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y + 10);
        ctx.stroke();

        // Speckle noise
        const speckCount = 12000;
        for (let i = 0; i < speckCount; i++) {
          const x = Math.random() * this.worldW;
          const y = Math.random() * this.worldH;
          if (y < Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 8) continue; // keep mostly below surface
          const a = Math.random() * 0.08;
          ctx.fillStyle = `rgba(0,0,0,${a})`;
          ctx.fillRect(x, y, 1, 1);
        }

        // Soft sand visual overlays
        if (Array.isArray(softSandZones)) {
          for (const z of softSandZones) {
            ctx.fillStyle = 'rgba(248,233,210,0.25)';
            ctx.fillRect(z.from, 0, z.to - z.from, this.worldH);
          }
        }

        tex.refresh();
      }

      this.groundImage = this.add.image(this.worldW/2, this.worldH/2, key).setDepth(0);

      // Foreground shadow vignette
      this.vignette = this.add.rectangle(0, 0, 1, 1, 0x0b0f14, 0.0).setOrigin(0);
      this.vignette.setScrollFactor(0).setDepth(200);
    }

    _createGroundPhysics(samples, softSandZones) {
      // Approximate terrain with overlapping static rectangles for smooth rolling.
      const Matter = Phaser.Physics.Matter.Matter;

      this.groundBodies = [];
      const thickness = 48;

      for (let i = 0; i < samples.length - 1; i++) {
        const p1 = samples[i];
        const p2 = samples[i + 1];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.sqrt(dx*dx + dy*dy);

        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        const angle = Math.atan2(dy, dx);

        let fr = 0.85;
        if (Array.isArray(softSandZones)) {
          for (const z of softSandZones) {
            if (midX >= z.from && midX <= z.to) { fr = 1.25; break; }
          }
        }

        const body = this.matter.add.rectangle(midX, midY + thickness/2, len + 10, thickness, {
          isStatic: true,
          friction: fr,
          restitution: 0.0,
          chamfer: { radius: 10 }
        });
        body.label = 'ground';
        Matter.Body.setAngle(body, angle);
        this.groundBodies.push(body);
      }
    }

    _spawnCoins(xs) {
      this.coins = [];
      for (const x of xs) {
        const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 64;
        const coin = this.matter.add.image(x, y, 'coin', null, { isStatic: true, isSensor: true });
        coin.setDepth(10);
        coin.body.label = 'coin';
        coin.body.coinValue = 10;
        this.coins.push(coin);
      }
    }

    _spawnSigns(signs) {
      this.signObjs = [];
      const t = (k) => Rafiah.I18N.t(k);

      for (const s of signs) {
        const x = s.x;
        const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 150;

        const panel = this.add.image(x, y, 'svg_sign').setDepth(5).setScale(0.8);
        const text = this.add.text(x, y - 8, t(s.text_key), {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '20px',
          color: '#0b0f14',
          fontStyle: 'bold',
          align: 'center'
        }).setOrigin(0.5).setDepth(6);

        this.signObjs.push({ panel, text });
      }
    }

    _spawnFoodSpots(spots) {
      this.foodSpots = [];
      for (const f of spots) {
        const sensor = this.matter.add.rectangle(f.x, f.y - 60, 140, 200, { isStatic: true, isSensor: true });
        sensor.label = 'food';
        sensor.foodBrand = f.brand;
        this.foodSpots.push(sensor);
      }
    }

    _spawnCheckpoints(checkpoints) {
      this.checkpointSensors = [];
      for (let i = 0; i < checkpoints.length; i++) {
        const x = checkpoints[i];
        const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 80;
        const sensor = this.matter.add.rectangle(x, y, 160, 240, { isStatic: true, isSensor: true });
        sensor.label = 'checkpoint';
        sensor.cpIndex = i;
        this.checkpointSensors.push(sensor);

        // small marker flag
        const flag = this.add.text(x, y - 60, '⛳', {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '28px',
          color: '#1D2A35'
        }).setOrigin(0.5).setDepth(20);
      }
    }

    _spawnFinish(finish) {
      if (!finish) finish = { x: 2550, y: 320 };
      const x = finish.x;
      const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 100;

      const sensor = this.matter.add.rectangle(x, y, 220, 280, { isStatic: true, isSensor: true });
      sensor.label = 'finish';
      this.finishSensor = sensor;

      // Camp visuals
      this.camp = this.add.container(x, Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 20).setDepth(15);
      const tent = this.add.rectangle(0, -50, 180, 90, 0xF8E9D2, 0.95).setStrokeStyle(6, 0x000000, 0.5);
      const fire = this.add.circle(-50, 0, 18, 0xF4C27A, 1).setStrokeStyle(4, 0x000000, 0.5);
      const tea = this.add.image(60, 0, 'svg_kettle').setScale(0.55);
      const label = this.add.text(0, -110, (Rafiah.I18N.lang === 'ar') ? 'المخيم' : 'Camp', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '22px',
        color: '#1D2A35',
        fontStyle: 'bold'
      }).setOrigin(0.5);
      this.camp.add([tent, fire, tea, label]);
    }

    _spawnDogs(dogs) {
      this.dogs = [];
      for (let i = 0; i < dogs.length; i++) {
        const d = dogs[i];
        const p0 = { x: d.path[0][0], y: d.path[0][1] };
        const p1 = { x: d.path[1][0], y: d.path[1][1] };
        const img = this.matter.add.image(p0.x, p0.y, 'svg_dog', null, { isStatic: true, isSensor: true });
        img.setDepth(12);
        img.setScale(0.9);
        img.body.label = 'dog';
        img.body.dogIndex = i;

        // movement state
        this.dogs.push({
          img,
          a: p0,
          b: p1,
          dir: 1,
          speed: d.speed || 60
        });

        // bark on spawn
        Rafiah.Audio.playSfx('dog_bark');
      }
    }

    _spawnCamels(camels) {
      this.camels = [];
      for (let i = 0; i < camels.length; i++) {
        const c = camels[i];
        const x = c.x, y = c.y;
        const par = (typeof c.parallax === 'number') ? c.parallax : 0.85;

        const img = this.add.image(x, y, 'svg_camel');
        img.setDepth(3);
        img.setScale(0.9);
        img.setAlpha(0.9);
        img.setScrollFactor(par);

        // Gentle movement
        this.camels.push({
          img,
          baseX: x,
          dir: (i % 2 === 0) ? 1 : -1,
          speed: 10 + Math.random() * 8,
          parallax: par
        });
      }
    }

    _setupSandstorm(stormCfg) {
      const cfg = stormCfg || { enabled: true, minSec: 25, maxSec: 45, durationSec: 4 };
      this.storm.enabled = !!cfg.enabled;
      this.storm.durationMs = (cfg.durationSec || 4) * 1000;
      const min = (cfg.minSec || 25) * 1000;
      const max = (cfg.maxSec || 45) * 1000;
      this.storm.delayMs = Math.floor(min + Math.random() * (max - min));

      // Overlay setup (disabled by default)
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;
      this.stormOverlay = this.add.container(0, 0).setDepth(150).setScrollFactor(0);
      const dark = this.add.rectangle(w/2, h/2, w, h, 0xA86B38, 0.15);
      const noise = this.add.tileSprite(w/2, h/2, w, h, 'noise256');
      noise.setAlpha(0.25);
      noise.blendMode = Phaser.BlendModes.MULTIPLY;

      const dust = this.add.rectangle(w/2, h/2, w, h, 0xE7C590, 0.12);
      this.stormOverlay.add([dark, dust, noise]);
      this.stormOverlay.setAlpha(0);
    }

    _startSandstorm(nowMs) {
      if (!this.storm.enabled || this.storm.active) return;
      this.storm.active = true;
      this.storm.startedAt = nowMs;
      this.storm.endsAt = nowMs + this.storm.durationMs;
      this.storm.windX = (Math.random() < 0.5 ? -1 : 1) * 0.0015;
      this.storm.survived = true;

      // Overlay fade in
      this.tweens.add({
        targets: this.stormOverlay,
        alpha: 1,
        duration: 200,
        ease: 'Quad.Out'
      });

      Rafiah.Audio.startSandstorm();
      this.events.emit('toast', { text: Rafiah.I18N.t('toast.sandstorm') });
    }

    _endSandstorm() {
      if (!this.storm.active) return;
      this.storm.active = false;

      this.tweens.add({
        targets: this.stormOverlay,
        alpha: 0,
        duration: 300,
        ease: 'Quad.In'
      });

      Rafiah.Audio.stopSandstorm();

      if (this.storm.survived) {
        this._addScore(30);
        this.events.emit('toast', { text: Rafiah.I18N.t('toast.storm_bonus') });
      }
    }

    _setupCollisions() {
      const Matter = Phaser.Physics.Matter.Matter;

      // Track wheel contacts
      const isWheel = (b) => (b && (b.label === 'wheelL' || b.label === 'wheelR'));
      const isGround = (b) => (b && b.label === 'ground');

      this.matter.world.on('collisionstart', (ev) => {
        for (const pair of ev.pairs) {
          const a = pair.bodyA;
          const b = pair.bodyB;

          // Wheel-ground contacts
          if (isWheel(a) && isGround(b)) this._wheelContact(a.label, +1);
          if (isWheel(b) && isGround(a)) this._wheelContact(b.label, +1);

          // Gameplay collisions (sensors)
          this._handleCollisionPair(a, b);
          this._handleCollisionPair(b, a);
        }
      });

      this.matter.world.on('collisionend', (ev) => {
        for (const pair of ev.pairs) {
          const a = pair.bodyA;
          const b = pair.bodyB;

          if (isWheel(a) && isGround(b)) this._wheelContact(a.label, -1);
          if (isWheel(b) && isGround(a)) this._wheelContact(b.label, -1);
        }
      });
    }

    _wheelContact(wheelLabel, delta) {
      if (wheelLabel === 'wheelL') this.wheelContacts.L = Math.max(0, this.wheelContacts.L + delta);
      if (wheelLabel === 'wheelR') this.wheelContacts.R = Math.max(0, this.wheelContacts.R + delta);
    }

    _handleCollisionPair(a, b) {
      if (!a || !b) return;
      if (!this.car || !this.car.body || !this.car.body.body) return;
      if (this.finished) return;

      const carBody = this.car.body.body;

      // coin pickup
      if (a.label === 'carBody' && b.label === 'coin') {
        this._pickupCoin(b);
      }

      // dog
      if (a.label === 'carBody' && b.label === 'dog') {
        this._hitDog(b);
      }

      // checkpoint
      if (a.label === 'carBody' && b.label === 'checkpoint') {
        this._checkpoint(b);
      }

      // finish
      if (a.label === 'carBody' && b.label === 'finish') {
        this._finish();
      }

      // food spots (sensor rectangles)
      if (a.label === 'carBody' && b.label === 'food') {
        this._food(b);
      }
    }

    _pickupCoin(coinBody) {
      // coinBody is a Matter body (sensor). We need to find its game object.
      const obj = coinBody.gameObject;
      if (!obj || !obj.active) return;

      this._addScore(10);
      Rafiah.Audio.playSfx('coin');
      Rafiah.Particles.dust(this, obj.x, obj.y + 10, { count: 2, scale: 0.55, life: 320 });
      obj.destroy();
    }

    _hitDog(dogBody) {
      const obj = dogBody.gameObject;
      if (!obj || !obj.active) return;

      const speed = Rafiah.Physics.getSpeed(this.car);

      const family = !!Rafiah.config.mode.familySafe;
      const arcade = !!Rafiah.config.mode.arcadeCartoon;

      if (family && !arcade) {
        // FamilySafe: poof to coins (no harm, no gore)
        Rafiah.Audio.playSfx('dog_bark');
        Rafiah.Particles.coinPoof(this, obj.x, obj.y);
        obj.destroy();
      } else {
        // ArcadeCartoon (optional): cartoon-only red puff
        if (speed > 6.0) {
          Rafiah.Audio.playSfx('dog_bark');
          Rafiah.Particles.dust(this, obj.x, obj.y, { count: 8, scale: 0.9, life: 520, tint: 0xFF3333 });
          obj.destroy();
        } else {
          // low speed: slowdown
          const Matter = Phaser.Physics.Matter.Matter;
          const v = this.car.body.body.velocity;
          Matter.Body.setVelocity(this.car.body.body, { x: v.x * 0.6, y: v.y });
          Rafiah.Audio.playSfx('dog_bark');
        }
      }
    }

    _checkpoint(cpBody) {
      const idx = cpBody.cpIndex;
      if (idx === undefined || idx === null) return;
      if (idx <= this.checkpointIndex) return;

      this.checkpointIndex = idx;
      const x = Rafiah.level.checkpoints[idx];
      const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x) - 40;
      this.checkpointPos = { x, y };

      this._addScore(15);
      Rafiah.Audio.playSfx('checkpoint');
      this.events.emit('toast', { text: Rafiah.I18N.t('toast.checkpoint') });

      // Small sparkle
      Rafiah.Particles.coinPoof(this, x, y - 30);
    }

    _food(foodBody) {
      const brand = foodBody.foodBrand;
      if (!brand || this.foodUsed[brand]) return;

      this.foodUsed[brand] = true;
      if (brand === 'shalimar') {
        this._addScore(20);
        Rafiah.Audio.playSfx('sizzling');
        this.events.emit('toast', { text: Rafiah.I18N.t('toast.food.shalimar') });
      } else if (brand === 'albaik') {
        this._addScore(20);
        Rafiah.Audio.playSfx('cheer');
        this.events.emit('toast', { text: Rafiah.I18N.t('toast.food.albaik') });
      } else if (brand === 'zad') {
        this._addScore(10);
        Rafiah.Audio.playSfx('cheer');
        this.events.emit('toast', { text: Rafiah.I18N.t('toast.food.zad') });
      }
    }

    _crash(reason) {
      if (this.crashCooldownMs > 0) return;
      this.crashCooldownMs = 600;

      // Mark storm as failed if crash during storm.
      if (this.storm.active) this.storm.survived = false;

      // Respawn at last checkpoint
      Rafiah.Physics.respawn(this.car, this.checkpointPos.x, this.checkpointPos.y);
      this.comboStep = 0;
      this.events.emit('combo', { combo: this.comboStep });

      // camera micro shake
      if (!Rafiah.reducedMotion) this.cameras.main.shake(120, 0.004);

      this.events.emit('toast', { text: (Rafiah.I18N.lang === 'ar') ? 'يا ساتر… رجعنا للنقطة 😅' : 'Oops… back to checkpoint 😅' });
    }

    _finish() {
      if (this.finished) return;
      this.finished = true;

      // Stop storm if active
      if (this.storm.active) this._endSandstorm();

      // Finish bonus
      this._addScore(100);

      // Unlock Prado
      if (!Rafiah.unlockedPrado) {
        Rafiah.unlockedPrado = true;
        Rafiah.Storage.set('rafiah_unlocked_prado', true);
      }

      // Rank
      const s = this.score;
      let rank = 'C';
      if (s >= 220) rank = 'S';
      else if (s >= 180) rank = 'A';
      else if (s >= 140) rank = 'B';

      // Freeze physics
      this.matter.world.enabled = false;

      Rafiah.Audio.playSfx('cheer');
      Rafiah.Particles.confetti(this, this.car.body.x, this.car.body.y - 120);

      this.events.emit('finish', { score: this.score, rank });

      // Big popup in UI scene will show "وين الملح؟"
    }

    _addScore(n) {
      this.score += n;
      this.events.emit('score', { score: this.score });
    }

    _inSoftSand(x) {
      const zones = Rafiah.level.softSand || [];
      for (const z of zones) {
        if (x >= z.from && x <= z.to) return true;
      }
      return false;
    }

    update(time, delta) {
      if (!this.car || !this.car.body || !this.car.body.body) return;
      if (this.finished) return;

      const nowMs = this.time.now;

      if (this.crashCooldownMs > 0) {
        this.crashCooldownMs -= delta;
      }

      // Read inputs (desktop keys + mobile buttons -> shared Rafiah.Input)
      const I = Rafiah.Input;
      const M = I.mobile || {};
      const keys = this.keys;

      I.up = (keys.up.isDown || keys.w.isDown || M.up);
      I.down = (keys.down.isDown || keys.s.isDown || M.down);
      I.left = (keys.left.isDown || keys.a.isDown || M.left);
      I.right = (keys.right.isDown || keys.d.isDown || M.right);
      I.nitro = (keys.shift.isDown || M.nitro);
      I.handbrake = (keys.space.isDown || M.handbrake);

      // Pause toggle key handled in UIScene (P). We just expose key state.
      I.pausePressed = Phaser.Input.Keyboard.JustDown(keys.p);

      // Determine grounded from wheel contacts
      const grounded = (this.wheelContacts.L > 0) || (this.wheelContacts.R > 0);
      Rafiah.Physics.setGrounded(this.car, grounded);

      // Soft sand
      const inSoft = this._inSoftSand(this.car.body.x);

      // Update physics car
      const physicsOut = Rafiah.Physics.update(this.car, I, delta, Rafiah.config, { inSoftSand: inSoft });

      // Nitro effects
      if (physicsOut.nitroJust) {
        Rafiah.Audio.playSfx('nitro');
        Rafiah.Particles.dust(this, this.car.body.x - 60, this.car.body.y + 30, { count: 10, scale: 1.0, life: 620 });
        if (!Rafiah.reducedMotion) this.cameras.main.shake(120, 0.002);
        this.events.emit('nitro', { active: true });
      }

      // Handbrake effects
      if (physicsOut.handbrakeJust) {
        Rafiah.Audio.playSfx('skid');
        Rafiah.Particles.dust(this, this.car.body.x, this.car.body.y + 40, { count: 6, scale: 0.9, life: 420 });
      }

      // Throttle burst sfx
      if (physicsOut.throttleEdge) {
        Rafiah.Audio.playSfx('engine_rev');
      }
      Rafiah.Audio.updateEngine(physicsOut.throttle, physicsOut.speed);

      // Sand puff in soft sand
      if (inSoft && physicsOut.speed > 3.0 && Math.random() < 0.25) {
        Rafiah.Particles.dust(this, this.car.body.x, this.car.body.y + 55, { count: 2, scale: 0.7, life: 380 });
      }

      // Update parallax layers based on camera scroll
      const cam = this.cameras.main;
      const sx = cam.scrollX;
      this.mount.tilePositionX = sx * 0.35;
      this.mids.tilePositionX = sx * 0.60;
      this.near.tilePositionX = sx * 0.85;
      this.haze.tilePositionX = sx * 0.12 + time * 0.02;
      this.haze.tilePositionY = time * 0.03;

      // Sandstorm timing
      if (this.storm.enabled) {
        if (!this.storm.active && nowMs >= this.storm.delayMs) {
          this._startSandstorm(nowMs);
        }
        if (this.storm.active) {
          // Apply wind force
          const Matter = Phaser.Physics.Matter.Matter;
          Matter.Body.applyForce(this.car.body.body, this.car.body.body.position, { x: this.storm.windX, y: 0 });

          // Animate noise
          const noiseLayer = this.stormOverlay.list[2];
          noiseLayer.tilePositionX += 6;
          noiseLayer.tilePositionY += 3;

          if (nowMs >= this.storm.endsAt) {
            this._endSandstorm();
          }
        }
      }

      // Landing / airtime scoring (clean crest)
      if (this.car.justLanded) {
        const airMs = this.car.lastAirTimeMs || 0;
        const vy = Math.abs(this.car.body.body.velocity.y);
        const angleDeg = Math.abs(Phaser.Math.RadToDeg(this.car.body.body.angle));

        // Kettle stability on hard landings
        const hard = (vy > 7.0) || (angleDeg > 40);
        if (hard) {
          this.car.stability += vy * 12 + angleDeg * 0.6;
          if (this.car.stability > 100) {
            this.car.stability = 0;
            this._addScore(-10);
            Rafiah.Audio.playSfx('kettle_spill');
            Rafiah.Particles.steam(this, this.car.body.x + 40, this.car.body.y - 20);
            this.events.emit('kettle', {});
            this.events.emit('toast', { text: Rafiah.I18N.t('toast.kettle') });
            if (this.storm.active) this.storm.survived = false;
          }
        } else {
          // recover stability slowly
          this.car.stability = Math.max(0, this.car.stability - 10);
        }

        // Clean landing scoring
        if (airMs >= 250 && vy < 7.5 && angleDeg < 45) {
          this._addScore(15);

          const now = nowMs;
          if (this.lastCleanLandingAt && (now - this.lastCleanLandingAt) <= 6000) {
            this.comboStep += 1;
            this._addScore(10 * this.comboStep);
          } else {
            this.comboStep = 0;
          }
          this.lastCleanLandingAt = now;

          this.events.emit('combo', { combo: this.comboStep });

          // landing dust + micro shake
          Rafiah.Particles.dust(this, this.car.body.x, this.car.body.y + 50, { count: 4, scale: 0.9, life: 520 });
          if (!Rafiah.reducedMotion) this.cameras.main.shake(90, 0.0015);
        } else {
          // break combo on bad landing
          if (this.comboStep !== 0) {
            this.comboStep = 0;
            this.events.emit('combo', { combo: this.comboStep });
          }
        }

        this.car.justLanded = false;
      }

      // Flip fail
      const angleAbs = Math.abs(Phaser.Math.RadToDeg(this.car.body.body.angle));
      if (angleAbs > 95) {
        this.flipTimerMs += delta;
        if (this.flipTimerMs > 1200) {
          this.flipTimerMs = 0;
          this._crash('flip');
        }
      } else {
        this.flipTimerMs = Math.max(0, this.flipTimerMs - delta * 0.5);
      }

      // Out-of-bounds safety
      if (this.car.body.y > this.worldH + 240) {
        this._crash('fall');
      }

      // Update dogs movement
      this._updateDogs(delta);

      // Update camels movement
      this._updateCamels(delta);

      // Update car animation frame (state machine)
      this._updateCarAnim(physicsOut);

      // FPS-based particle quality (check ~twice per second)
      this._hudTimer += delta;
      if (this._hudTimer >= 500) {
        this._hudTimer = 0;
        const fps = this.game.loop.actualFps || 60;
        if (fps < 40) Rafiah.Particles.setQuality(0.5);
        else if (fps > 52) Rafiah.Particles.setQuality(1.0);

        // Emit HUD snapshot
        this.events.emit('hud', {
          speed: physicsOut.speed,
          kmh: physicsOut.speed * 3.6,
          score: this.score,
          combo: this.comboStep,
          nitro: this._nitroHud()
        });
      }
    }

    _nitroHud() {
      // 0..1 readiness (cooldown)
      const cd = this.car.nitroCooldownMs || 0;
      const active = this.car.nitroActiveMs || 0;
      const dur = (Rafiah.config.nitro.durationSec || 1.25) * 1000;
      const maxCd = (Rafiah.config.nitro.cooldownSec || 4.0) * 1000;

      if (active > 0) return { value: active / dur, state: 'active' };
      if (cd > 0) return { value: 1 - (cd / maxCd), state: 'cooldown' };
      return { value: 1, state: 'ready' };
    }

    _updateDogs(delta) {
      if (!this.dogs) return;
      const Matter = Phaser.Physics.Matter.Matter;
      const dt = delta / 1000;

      for (const d of this.dogs) {
        if (!d.img || !d.img.body) continue;

        const target = (d.dir > 0) ? d.b : d.a;
        const dx = target.x - d.img.x;
        const dist = Math.abs(dx);
        const step = d.speed * dt;

        let nx = d.img.x;
        if (dist <= step) {
          nx = target.x;
          d.dir *= -1;
        } else {
          nx = d.img.x + Math.sign(dx) * step;
        }

        Matter.Body.setPosition(d.img.body, { x: nx, y: d.img.y });

        // face direction
        d.img.setFlipX(d.dir < 0);
      }
    }

    _camelOverlap(camelImg) {
      try {
        if (!camelImg || !this.car || !this.car.body) return false;
        const cam = this.cameras.main;
        const car = this.car.body;

        // Screen positions (accounting for scrollFactor)
        const carSX = car.x - cam.scrollX;
        const carSY = car.y - cam.scrollY;

        const cSX = camelImg.x - cam.scrollX * camelImg.scrollFactorX;
        const cSY = camelImg.y - cam.scrollY * camelImg.scrollFactorY;

        // Use slightly smaller hitboxes for fairness
        const carW = car.displayWidth * 0.55;
        const carH = car.displayHeight * 0.42;

        const cW = camelImg.displayWidth * 0.55;
        const cH = camelImg.displayHeight * 0.50;

        const r1 = new Phaser.Geom.Rectangle(carSX - carW / 2, carSY - carH * 0.65, carW, carH);
        const r2 = new Phaser.Geom.Rectangle(cSX - cW / 2, cSY - cH * 0.60, cW, cH);

        return Phaser.Geom.Intersects.RectangleToRectangle(r1, r2);
      } catch (e) {
        return false;
      }
    }

    _updateCamels(delta) {
      if (!this.camels) return;
      const dt = delta / 1000;

      for (const c of this.camels) {
        const img = c.img;
        if (!img) continue;

        const nx = img.x + c.dir * c.speed * dt;
        const span = 120;
        if (nx > c.baseX + span) c.dir = -1;
        if (nx < c.baseX - span) c.dir = 1;

        img.x = nx;
        img.setFlipX(c.dir < 0);

        // Visual-aligned collision check (screen space) so parallax remains fair.
        if (this._camelOverlap(img)) {
          this._crash('camel');
        }
      }
    }

    _updateCarAnim(physicsOut) {
      const car = this.car.body;
      const grounded = this.car.grounded;
      const speed = physicsOut.speed;
      const throttle = physicsOut.throttle;
      const brake = physicsOut.brake;

      let anim = this.car.spriteKey + '_idle';

      if (this.car.nitroActiveMs > 0) anim = this.car.spriteKey + '_boost';
      else if (!grounded) anim = this.car.spriteKey + '_jump';
      else if (brake > 0 && speed > 1.5) anim = this.car.spriteKey + '_brake';
      else if (this.car.handbrakeMs > 0 && speed > 2.0) anim = this.car.spriteKey + '_drift';
      else if (this.car.justLanded) anim = this.car.spriteKey + '_land';
      else if (throttle > 0 && speed > 0.8) anim = this.car.spriteKey + '_accel';
      else if (speed > 0.6 && throttle === 0) anim = this.car.spriteKey + '_bounce';

      if (this.car.lastAnim !== anim) {
        this.car.lastAnim = anim;
        car.anims.play(anim, true);
      }
    }
  }

  Rafiah.LevelScene = LevelScene;
})();
