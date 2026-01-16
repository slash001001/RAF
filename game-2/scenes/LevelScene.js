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

      this.stormNoise = null;
      this.stormWindStreaks = [];

      this.flipTimerMs = 0;
      this.finished = false;
      this.crashCooldownMs = 0;

      // HUD throttle update throttling
      this._hudTimer = 0;

      // Visual polish (2026-cartoon details)
      this.decorLayer = null;
      this.tracksRT = null;
      this._trackDrawMs = 0;

      this.skyAsr = null;
      this.skySunset = null;
      this.sunRays = null;
      this.clouds = null;
      this.birds = [];

      this.speedLines = null;
      this.vignetteImg = null;
      this.colorGrade = null;

      this.carShadow = null;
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

      // Screen-space polish overlays (vignette, warm grade, nitro speed lines)
      this._createPostFX();

      // Terrain visuals + physics
      const terrainSamples = Rafiah.Utils.buildTerrainSamples(level.terrain, 28);
      this.terrainSamples = terrainSamples;

      this._createGroundVisual(terrainSamples, level.softSand);
      this._createGroundPhysics(terrainSamples, level.softSand);

      // Tire tracks + small decor on top of sand
      this._createTireTracksLayer();
      this._spawnDecor(level.softSand);

      // Spawn car
      const spawn = level.spawn || { x: 60, y: 340 };
      this.checkpointPos = { x: spawn.x, y: spawn.y };
      this.checkpointIndex = -1;

      this.car = Rafiah.Physics.createCar(this, spawn.x, spawn.y, cfg.vehicle || spawn.vehicle || 'gmc');

      // Ensure the car reads on top of the sand + objects (cartoon clarity)
      this.car.body.setDepth(24);

      // Shadow under the car (adds depth + modern feel)
      this._createCarShadow();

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

      // --- Sky (two layers): After-Asr ➜ warm sunset (crossfaded by progress)
      const ensureSky = (key, top, mid, bottom, sunTint) => {
        if (this.textures.exists(key)) return;
        const tex = this.textures.createCanvas(key, w, h);
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, w, h);

        const grd = ctx.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, top);
        grd.addColorStop(0.55, mid);
        grd.addColorStop(1, bottom);
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, w, h);

        // Soft sun glow
        const sunX = w * 0.82;
        const sunY = h * 0.2;
        const rg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
        rg.addColorStop(0, `rgba(${sunTint.r},${sunTint.g},${sunTint.b},0.95)`);
        rg.addColorStop(0.32, `rgba(${sunTint.r},${sunTint.g},${sunTint.b},0.25)`);
        rg.addColorStop(1, `rgba(${sunTint.r},${sunTint.g},${sunTint.b},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 260, 0, Math.PI * 2);
        ctx.fill();

        // Tiny distant haze band
        const hz = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.55);
        hz.addColorStop(0, 'rgba(248,233,210,0)');
        hz.addColorStop(0.5, 'rgba(248,233,210,0.12)');
        hz.addColorStop(1, 'rgba(248,233,210,0)');
        ctx.fillStyle = hz;
        ctx.fillRect(0, h * 0.34, w, h * 0.30);

        tex.refresh();
      };

      ensureSky('sky_asr', '#FAD97C', '#F8E9D2', '#E7C590', { r: 248, g: 233, b: 210 });
      ensureSky('sky_sunset', '#F8B05A', '#FAD97C', '#E7C590', { r: 244, g: 194, b: 122 });

      // Clouds pattern (subtle)
      this._ensurePattern('cloud_pat', 512, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        for (let i = 0; i < 9; i++) {
          const x = Math.random() * W;
          const y = 40 + Math.random() * 90;
          const r = 24 + Math.random() * 38;
          ctx.fillStyle = 'rgba(248,233,210,0.32)';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x + r * 0.8, y + 6, r * 0.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x - r * 0.7, y + 10, r * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Sun rays texture (512) — very light, screen blended
      if (!this.textures.exists('sunrays512')) {
        const tex = this.textures.createCanvas('sunrays512', 512, 512);
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 512, 512);
        ctx.translate(256, 256);

        ctx.strokeStyle = 'rgba(248,233,210,0.10)';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          ctx.globalAlpha = 0.06 + Math.random() * 0.08;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
          ctx.lineTo(Math.cos(a) * 250, Math.sin(a) * 250);
          ctx.stroke();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        tex.refresh();
      }

      // Pattern layers
      this._ensurePattern('mount_pat', 1024, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        // far mountains silhouette
        ctx.fillStyle = 'rgba(168,107,56,0.22)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.quadraticCurveTo(W*0.25, H*0.45, W*0.5, H*0.72);
        ctx.quadraticCurveTo(W*0.75, H*0.95, W, H*0.6);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        // subtle ridge line
        ctx.strokeStyle = 'rgba(0,0,0,0.10)';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, H*0.78);
        ctx.quadraticCurveTo(W*0.25, H*0.45, W*0.5, H*0.72);
        ctx.quadraticCurveTo(W*0.75, H*0.95, W, H*0.6);
        ctx.stroke();
      });

      this._ensurePattern('mid_dunes_pat', 1024, 256, (ctx, W, H) => {
        ctx.clearRect(0, 0, W, H);
        // mid dunes
        ctx.fillStyle = 'rgba(231,197,144,0.48)';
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

        // dune ripples
        ctx.strokeStyle = 'rgba(168,107,56,0.10)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const yy = H*0.72 + i*10;
          ctx.beginPath();
          ctx.moveTo(0, yy);
          ctx.quadraticCurveTo(W*0.35, yy-6, W*0.7, yy+4);
          ctx.quadraticCurveTo(W*0.86, yy+8, W, yy+2);
          ctx.stroke();
        }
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

          // outline for cartoon readability
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(x, y, r*1.2, r, 0, 0, Math.PI*2);
          ctx.stroke();

          // occasional shrub blob (green-ish)
          if (Math.random() < 0.35) {
            ctx.fillStyle = 'rgba(47,125,50,0.22)';
            ctx.beginPath();
            ctx.arc(x + r*0.6, y - r*0.5, r*0.65, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // Create layers (fixed to camera, we shift tilePosition for parallax)
      this.skyAsr = this.add.image(w/2, h/2, 'sky_asr').setScrollFactor(0).setDepth(-40);
      this.skySunset = this.add.image(w/2, h/2, 'sky_sunset').setScrollFactor(0).setDepth(-39).setAlpha(0);

      // Sun rays (very subtle)
      this.sunRays = this.add.image(w*0.82, h*0.2, 'sunrays512')
        .setScrollFactor(0)
        .setDepth(-38)
        .setAlpha(0.12);
      this.sunRays.setBlendMode(Phaser.BlendModes.SCREEN);
      this.sunRays.setScale(1.3);

      // Clouds drift
      this.clouds = this.add.tileSprite(w/2, h*0.2, w, 220, 'cloud_pat')
        .setScrollFactor(0)
        .setDepth(-37)
        .setAlpha(0.35);
      this.clouds.blendMode = Phaser.BlendModes.SCREEN;

      this.mount = this.add.tileSprite(w/2, h*0.38, w, 320, 'mount_pat').setScrollFactor(0).setDepth(-20);
      this.mids = this.add.tileSprite(w/2, h*0.52, w, 320, 'mid_dunes_pat').setScrollFactor(0).setDepth(-10);
      this.near = this.add.tileSprite(w/2, h*0.66, w, 320, 'near_rocks_pat').setScrollFactor(0).setDepth(-5);

      // Heat haze overlay (subtle)
      this.haze = this.add.tileSprite(w/2, h/2, w, h, 'noise256')
        .setScrollFactor(0)
        .setAlpha(0.045)
        .setDepth(-1);
      this.haze.blendMode = Phaser.BlendModes.SCREEN;

      // Distant birds (small V silhouettes)
      this._spawnBirds(w, h);
    }

    _spawnBirds(w, h) {
      // keep existing birds if scene restarts
      for (const b of this.birds) { if (b && b.img) b.img.destroy(); }
      this.birds = [];

      const count = 6;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * w;
        const y = 60 + Math.random() * 120;
        const img = this.add.image(x, y, 'bird_v')
          .setScrollFactor(0)
          .setDepth(-36)
          .setAlpha(0.35 + Math.random() * 0.25)
          .setScale(0.7 + Math.random() * 0.6);
        this.birds.push({ img, vx: 6 + Math.random() * 12 });
      }
    }

    _createPostFX() {
      const cam = this.cameras.main;
      const w = cam.width;
      const h = cam.height;

      // Warm grade overlay (subtle; animated in _updateLighting)
      this.colorGrade = this.add.rectangle(w / 2, h / 2, w, h, 0xF4C27A, 0.0)
        .setScrollFactor(0)
        .setDepth(140);
      this.colorGrade.blendMode = Phaser.BlendModes.MULTIPLY;

      // Vignette for contrast + readability
      this.vignetteImg = this.add.image(w / 2, h / 2, 'vignette512')
        .setScrollFactor(0)
        .setDepth(142)
        .setAlpha(0.22);
      this.vignetteImg.setScale(w / 512, h / 512);

      // Nitro speed lines (very short bursts)
      this.speedLines = this.add.image(w / 2, h / 2, 'speedlines512')
        .setScrollFactor(0)
        .setDepth(160)
        .setAlpha(0);
      this.speedLines.setScale(w / 512, h / 512);
      this.speedLines.setBlendMode(Phaser.BlendModes.SCREEN);
    }

    _createTireTracksLayer() {
      if (this.tracksRT) this.tracksRT.destroy();

      // RenderTexture covering the whole world (still small enough: 2800x720).
      // Blend MULTIPLY makes it look like sand compression marks.
      this.tracksRT = this.add.renderTexture(0, 0, this.worldW, this.worldH)
        .setOrigin(0)
        .setDepth(2)
        .setAlpha(0.33);
      this.tracksRT.setBlendMode(Phaser.BlendModes.MULTIPLY);
      this.tracksRT.clear();

      // Stamp object (not on display list) used to draw rotated brushes.
      this._trackStamp = this.make.image({ x: 0, y: 0, key: 'track_brush', add: false });
      this._trackStamp.setOrigin(0.5, 0.5);
      this._trackDrawMs = 0;
    }

    _spawnDecor(softSandZones) {
      if (this.decorLayer) this.decorLayer.destroy(true);
      this.decorLayer = this.add.container(0, 0).setDepth(3);

      // Deterministic-ish RNG (keeps layout stable-ish each run)
      let seed = 202612;
      const rnd = () => {
        seed |= 0;
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };

      const inSoft = (x) => {
        const zones = softSandZones || [];
        for (const z of zones) {
          if (x >= z.from && x <= z.to) return true;
        }
        return false;
      };

      // Place small rocks & shrubs along the surface.
      for (let x = 120; x < this.worldW - 140; x += 90) {
        if (rnd() < 0.22) continue; // leave some emptiness for readability

        const y = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
        const soft = inSoft(x);

        const roll = rnd();
        if (roll < 0.55) {
          const rock = this.add.image(x, y + 6, 'rock_sm');
          rock.setOrigin(0.5, 1);
          rock.setScale(0.28 + rnd() * 0.22);
          rock.setAlpha(soft ? 0.65 : 0.85);
          rock.setAngle(-6 + rnd() * 12);
          rock.setDepth(3);
          this.decorLayer.add(rock);
        } else {
          const shrub = this.add.image(x, y + 8, 'shrub_sm');
          shrub.setOrigin(0.5, 1);
          shrub.setScale(0.26 + rnd() * 0.20);
          shrub.setAlpha(soft ? 0.55 : 0.8);
          shrub.setAngle(-4 + rnd() * 8);
          shrub.setDepth(3);
          this.decorLayer.add(shrub);
        }
      }
    }

    _createCarShadow() {
      if (this.carShadow) this.carShadow.destroy();
      this.carShadow = this.add.ellipse(this.car.body.x, this.car.body.y + 60, 140, 34, 0x0b0f14, 0.22)
        .setDepth(23);
      this.carShadow.setBlendMode(Phaser.BlendModes.MULTIPLY);
    }

    _updateLighting(progress, time, physicsOut) {
      // Crossfade the sky to a warmer sunset as you progress.
      if (this.skyAsr) {
        // Fade the "after asr" layer a bit so sunset can take over cleanly.
        this.skyAsr.setAlpha(Phaser.Math.Clamp(1 - progress * 0.35, 0.65, 1));
      }
      if (this.skySunset) {
        // Keep some of the “after asr” layer always present.
        this.skySunset.setAlpha(Phaser.Math.Clamp(progress * 0.90, 0, 0.85));
      }

      // Gentle warm grade (screen-wide). Slightly stronger near the finish.
      if (this.colorGrade) {
        const speedT = Phaser.Math.Clamp((physicsOut?.speed || 0) / 12.5, 0, 1);
        const base = 0.02;
        const sunset = 0.07 * progress;
        const speedWarm = 0.02 * speedT;
        // Sandstorm desaturates a bit
        const storm = this.storm?.active ? 0.03 : 0.0;
        this.colorGrade.setAlpha(Phaser.Math.Clamp(base + sunset + speedWarm - storm, 0, 0.14));
      }

      // Vignette slightly increases towards the end (cinematic + readability)
      if (this.vignetteImg) {
        const a = 0.20 + progress * 0.10;
        this.vignetteImg.setAlpha(Phaser.Math.Clamp(a, 0.18, 0.34));
      }

      // Sun rays subtle pulse/rotation
      if (this.sunRays) {
        this.sunRays.setAlpha(0.10 + progress * 0.05);
        this.sunRays.rotation = time * 0.00004;
      }
    }

    _updateCameraLookAhead(physicsOut) {
      const cam = this.cameras.main;
      if (!cam || !cam.followOffset || !this.car?.body?.body) return;
      const vx = this.car.body.body.velocity.x || 0;
      const t = Phaser.Math.Clamp(Math.abs(vx) / 12.5, 0, 1);
      const look = Phaser.Math.Clamp(vx * (18 + 18 * t), -220, 220);
      const yOff = -18;
      cam.followOffset.set(look, yOff);
    }

    _updateBirds(time, delta) {
      if (!this.birds || this.birds.length === 0) return;
      const w = this.cameras.main.width;
      const dt = delta / 1000;

      for (const b of this.birds) {
        if (!b.img) continue;
        if (b.baseY === undefined) b.baseY = b.img.y;
        if (b.phase === undefined) b.phase = Math.random() * 10;

        b.img.x += b.vx * dt;
        if (b.img.x > w + 40) b.img.x = -40;

        b.img.y = b.baseY + Math.sin(time * 0.0012 + b.phase) * 2.0;
      }
    }

    _updateCoins(delta) {
      if (!this.coins) return;
      const dt = delta;
      for (const c of this.coins) {
        if (!c) continue;
        const img = c.img || c;
        if (!img || typeof img.rotation !== 'number') continue;
        if (img._spinSpeed === undefined) img._spinSpeed = 0.0022 + Math.random() * 0.0018;
        img.rotation += img._spinSpeed * dt;
      }
    }

    _updateCarShadow() {
      if (!this.carShadow || !this.car || !this.car.body) return;

      const x = this.car.body.x;
      const groundY = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
      const air = Math.max(0, groundY - this.car.body.y);
      const t = Phaser.Math.Clamp(air / 220, 0, 1);

      this.carShadow.x = x;
      this.carShadow.y = groundY + 64;

      this.carShadow.width = 140 * (1 - 0.45 * t);
      this.carShadow.height = 34 * (1 - 0.55 * t);
      this.carShadow.setAlpha(0.22 * (1 - 0.75 * t));
    }

    _updateTireTracks(delta, physicsOut) {
      if (!this.tracksRT || !this._trackStamp || !this.car || !this.car.body) return;
      if (Rafiah.reducedMotion) return; // optional: fewer moving/animated visuals

      // Throttle draw rate
      this._trackDrawMs += delta;
      if (this._trackDrawMs < 46) return; // ~ 21 stamps/s
      this._trackDrawMs = 0;

      if (!this.car.grounded) return;
      if ((physicsOut?.speed || 0) < 2.2) return;

      const stamp = this._trackStamp;
      const angle = this.car.body.body.angle;

      // More visible on hard sand, lighter on soft sand
      const inSoft = !!physicsOut?.inSoftSand;
      const speedT = Phaser.Math.Clamp((physicsOut?.speed || 0) / 12.5, 0, 1);
      const alpha = inSoft ? (0.08 + 0.08 * speedT) : (0.14 + 0.10 * speedT);

      // Longer marks at speed / with handbrake
      const long = (this.car.handbrakeMs > 0) ? 1.25 : 1.0;
      stamp.setScale(0.55 * long, 0.55);
      stamp.setRotation(angle);
      stamp.setAlpha(alpha);

      const offY = 6;
      const L = this.car.wheelL?.body?.position;
      const R = this.car.wheelR?.body?.position;
      if (L) {
        stamp.x = L.x;
        stamp.y = L.y + offY;
        this.tracksRT.draw(stamp);
      }
      if (R) {
        stamp.x = R.x;
        stamp.y = R.y + offY;
        this.tracksRT.draw(stamp);
      }

      // Tiny continuous dust at speed for “alive” feel
      if ((physicsOut?.throttle || 0) > 0 && (physicsOut?.speed || 0) > 3.2 && Math.random() < 0.22) {
        const px = this.car.body.x - 50;
        const py = this.car.body.y + 44;
        Rafiah.Particles.dust(this, px, py, { count: 1, scale: 0.55, life: 260 });
      }
    }

    _flashSpeedLines() {
      if (!this.speedLines) return;
      this.tweens.killTweensOf(this.speedLines);

      this.speedLines.setAlpha(0.36);
      this.speedLines.setRotation(Math.random() * Math.PI * 2);
      this.tweens.add({ targets: this.speedLines, alpha: 0, duration: 380, ease: 'Quad.Out' });
    }

    _squashCar() {
      if (Rafiah.reducedMotion) return;
      const spr = this.car?.body;
      if (!spr || !spr.setScale) return;

      const base = spr._baseScale || spr.scaleX || 0.55;
      spr._baseScale = base;
      this.tweens.killTweensOf(spr);

      spr.setScale(base * 1.04, base * 0.96);
      this.tweens.add({
        targets: spr,
        scaleX: base,
        scaleY: base,
        duration: 140,
        ease: 'Quad.Out'
      });
    }

    _updateStormWind(delta) {
      if (!this.stormWindStreaks || this.stormWindStreaks.length === 0) return;
      const dt = delta / 1000;
      const w = this.cameras.main.width;

      const dir = (this.storm.windX >= 0) ? 1 : -1;
      for (const s of this.stormWindStreaks) {
        const img = s.img;
        if (!img) continue;

        img.x += s.speed * dt * dir;
        img.y += Math.sin((this.time.now * 0.002) + s.phase) * 0.05;

        if (dir > 0 && img.x > w + 220) img.x = -220;
        if (dir < 0 && img.x < -220) img.x = w + 220;
      }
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

        // We want the ground texture to be **transparent above the surface** so the sky/parallax shows.
        ctx.clearRect(0, 0, this.worldW, this.worldH);

        // --- Ground shape
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
        ctx.lineTo(this.worldW, this.worldH);
        ctx.lineTo(0, this.worldH);
        ctx.closePath();

        // Fill base sand
        ctx.fillStyle = '#E7C590';
        ctx.fill();

        // Depth gradient (only inside the ground)
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        const depth = ctx.createLinearGradient(0, 0, 0, this.worldH);
        depth.addColorStop(0.0, 'rgba(248,233,210,0.38)');
        depth.addColorStop(0.45, 'rgba(0,0,0,0.00)');
        depth.addColorStop(1.0, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = depth;
        ctx.fillRect(0, 0, this.worldW, this.worldH);
        ctx.restore();

        // --- Surface outline (cartoon readability)
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 10;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y);
        ctx.stroke();

        // Crest highlight + lower shadow
        ctx.strokeStyle = 'rgba(248,233,210,0.55)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y - 2);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y - 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(168,107,56,0.18)';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(samples[0].x, samples[0].y + 10);
        for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i].x, samples[i].y + 10);
        ctx.stroke();

        // --- Dune ripples + speckles (again clipped to the ground)
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';

        // Ripples
        ctx.strokeStyle = 'rgba(0,0,0,0.055)';
        ctx.lineWidth = 2;
        for (let x = 0; x < this.worldW; x += 52) {
          const gy = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
          const yy = gy + 24 + (Math.random() * 110);
          const len = 70 + Math.random() * 90;
          const wob = -8 + Math.random() * 16;
          ctx.beginPath();
          ctx.moveTo(x, yy);
          ctx.quadraticCurveTo(x + len * 0.5, yy + wob, x + len, yy);
          ctx.stroke();
        }

        // Speckles / sand grain
        const speckCount = 12000;
        for (let i = 0; i < speckCount; i++) {
          const x = Math.random() * this.worldW;
          const gy = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
          const y = gy + 8 + Math.random() * (this.worldH - (gy + 8));
          const a = 0.03 + Math.random() * 0.08;
          ctx.fillStyle = `rgba(0,0,0,${a})`;
          ctx.fillRect(x, y, 1, 1);
        }

        // Micro-rock dots
        for (let i = 0; i < 420; i++) {
          const x = Math.random() * this.worldW;
          const gy = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
          const y = gy + 16 + Math.random() * 220;
          const r = 1 + Math.random() * 3;
          ctx.fillStyle = 'rgba(168,107,56,0.25)';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Soft sand visual overlays (lighter + extra ripples)
        if (Array.isArray(softSandZones)) {
          for (const z of softSandZones) {
            ctx.fillStyle = 'rgba(248,233,210,0.18)';
            ctx.fillRect(z.from, 0, z.to - z.from, this.worldH);

            ctx.strokeStyle = 'rgba(0,0,0,0.04)';
            ctx.lineWidth = 2;
            for (let k = 0; k < 70; k++) {
              const x = z.from + Math.random() * Math.max(8, (z.to - z.from));
              const gy = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, x);
              const y = gy + 18 + Math.random() * 160;
              const len = 60 + Math.random() * 80;
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.quadraticCurveTo(x + len * 0.5, y - 6 + Math.random() * 12, x + len, y);
              ctx.stroke();
            }
          }
        }

        ctx.restore();

        tex.refresh();
      }

      this.groundImage = this.add.image(this.worldW/2, this.worldH/2, key).setDepth(0);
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
        coin.setDepth(20);
        coin.setScale(0.95);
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

        // Shadow + panel for a cleaner “Angry Birds-like” sign read
        const shadow = this.add.image(x + 5, y + 6, 'svg_sign')
          .setDepth(4)
          .setScale(0.82)
          .setTint(0x0b0f14)
          .setAlpha(0.16);

        const panel = this.add.image(x, y, 'svg_sign')
          .setDepth(5)
          .setScale(0.82)
          .setAngle(-2 + Math.random() * 4);

        const text = this.add.text(x, y - 8, t(s.text_key), {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '20px',
          color: '#0b0f14',
          fontStyle: 'bold',
          align: 'center'
        }).setOrigin(0.5).setDepth(6);
        text.setStroke('#F8E9D2', 5);
        text.setShadow(0, 2, 'rgba(0,0,0,0.25)', 2, false, true);

        this.signObjs.push({ shadow, panel, text });
      }
    }

    _spawnFoodSpots(spots) {
      this.foodSpots = [];
      this.foodVisuals = [];
      for (const f of spots) {
        const ySurf = Rafiah.Utils.sampleTerrainY(Rafiah.level.terrain, f.x);
        const sensor = this.matter.add.rectangle(f.x, ySurf - 70, 160, 240, { isStatic: true, isSensor: true });
        sensor.label = 'food';
        sensor.foodBrand = f.brand;
        this.foodSpots.push(sensor);

        // Simple roadside kiosk (text-only, no logos) — adds “place” and cartoon detail
        const accent = (f.brand === 'shalimar') ? 0x2E86AB : (f.brand === 'albaik') ? 0xA86B38 : 0x1D2A35;
        const labelKey = (f.brand === 'shalimar') ? 'sign.shalimar' : (f.brand === 'albaik') ? 'sign.albaik' : 'sign.zad';

        const gx = this.add.graphics().setDepth(6);
        const bx = f.x - 52;
        const by = ySurf - 118;
        gx.fillStyle(0xF8E9D2, 0.95);
        gx.fillRoundedRect(bx, by, 104, 62, 12);
        gx.fillStyle(accent, 0.85);
        gx.fillRoundedRect(bx + 8, by + 8, 88, 16, 8);
        gx.lineStyle(6, 0x0b0f14, 0.35);
        gx.strokeRoundedRect(bx, by, 104, 62, 12);
        gx.lineStyle(4, 0x0b0f14, 0.25);
        gx.strokeRoundedRect(bx + 8, by + 8, 88, 16, 8);

        const txt = this.add.text(f.x, by + 16, Rafiah.I18N.t(labelKey), {
          fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
          fontSize: '18px',
          color: '#0b0f14',
          fontStyle: 'bold',
          align: 'center'
        }).setOrigin(0.5).setDepth(7);

        // Tiny smoke puff for “cooking vibe” (purely visual)
        const puff = this.add.circle(f.x + 34, by - 10, 7, 0xF8E9D2, 0.55).setDepth(5);
        this.tweens.add({
          targets: puff,
          y: puff.y - 18,
          alpha: 0,
          duration: 1200,
          repeat: -1,
          delay: 400 + Math.random() * 600
        });

        this.foodVisuals.push({ gx, txt, puff });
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

      // Rug / mat
      const rug = this.add.rectangle(0, 20, 280, 48, 0x2E86AB, 0.22).setStrokeStyle(4, 0x000000, 0.25);

      // Tent
      const tent = this.add.rectangle(0, -55, 200, 98, 0xF8E9D2, 0.95).setStrokeStyle(6, 0x000000, 0.5);
      const tentShade = this.add.rectangle(0, -35, 200, 38, 0x000000, 0.06);

      // Fire (two layers for flicker)
      const fireOuter = this.add.circle(-70, 6, 20, 0xF4C27A, 1).setStrokeStyle(4, 0x000000, 0.45);
      const fireInner = this.add.circle(-70, 6, 12, 0xF8E9D2, 0.9);

      // Small stones around the fire
      const stones = [];
      for (let i = 0; i < 6; i++) {
        const sx = -92 + i * 8;
        const sy = 26 + (i % 2) * 3;
        stones.push(this.add.circle(sx, sy, 4, 0xA86B38, 0.75).setStrokeStyle(2, 0x000000, 0.25));
      }

      // Tea kettle + steam
      const tea = this.add.image(80, 10, 'svg_kettle').setScale(0.60);
      const steam = this.add.circle(96, -10, 8, 0xF8E9D2, 0.0);

      // Camp label
      const label = this.add.text(0, -124, (Rafiah.I18N.lang === 'ar') ? 'المخيم' : 'Camp', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '22px',
        color: '#1D2A35',
        fontStyle: 'bold'
      }).setOrigin(0.5);

      // Sub-label (date tag)
      const sub = this.add.text(0, -100, (Rafiah.I18N.lang === 'ar') ? 'الرافعي جديد ١٢.٢٠٢٥' : 'Rafiah New 12.2025', {
        fontFamily: 'system-ui, -apple-system, Segoe UI, Tahoma, Arial',
        fontSize: '16px',
        color: '#0b0f14',
        fontStyle: 'bold'
      }).setOrigin(0.5);
      sub.setStroke('#F8E9D2', 4);
      sub.setAlpha(0.85);

      this.camp.add([rug, tent, tentShade, fireOuter, fireInner, ...stones, tea, steam, label, sub]);

      // Flicker + steam loop (lightweight)
      this.tweens.add({
        targets: fireOuter,
        scaleX: 1.08,
        scaleY: 0.92,
        yoyo: true,
        repeat: -1,
        duration: 220,
        ease: 'Sine.InOut'
      });
      this.tweens.add({
        targets: fireInner,
        alpha: 0.65,
        yoyo: true,
        repeat: -1,
        duration: 180,
        ease: 'Sine.InOut'
      });
      this.tweens.add({
        targets: steam,
        y: steam.y - 18,
        alpha: 0,
        duration: 1100,
        repeat: -1,
        delay: 500,
        onRepeat: () => {
          steam.y = -10;
          steam.alpha = 0.55;
          steam.x = 90 + Math.random() * 12;
        }
      });
    }

    _spawnDogs(dogs) {
      this.dogs = [];
      for (let i = 0; i < dogs.length; i++) {
        const d = dogs[i];
        const p0 = { x: d.path[0][0], y: d.path[0][1] };
        const p1 = { x: d.path[1][0], y: d.path[1][1] };
        const img = this.matter.add.image(p0.x, p0.y, 'svg_dog', null, { isStatic: true, isSensor: true });
        img.setDepth(22);
        img.setScale(0.9);
        img.body.label = 'dog';
        img.body.dogIndex = i;

        // movement state
        this.dogs.push({
          img,
          a: p0,
          b: p1,
          dir: 1,
          speed: d.speed || 60,
          seed: Math.random() * 10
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

      // Overlay setup (hidden by default)
      const w = this.cameras.main.width;
      const h = this.cameras.main.height;
      this.stormOverlay = this.add.container(0, 0).setDepth(150).setScrollFactor(0);

      // Warm dust tint + contrast drop
      const dark = this.add.rectangle(w/2, h/2, w, h, 0xA86B38, 0.14);
      const dust = this.add.rectangle(w/2, h/2, w, h, 0xE7C590, 0.12);

      // Grain / noise layer
      const noise = this.add.tileSprite(w/2, h/2, w, h, 'noise256');
      noise.setAlpha(0.25);
      noise.blendMode = Phaser.BlendModes.MULTIPLY;
      this.stormNoise = noise;

      this.stormOverlay.add([dark, dust, noise]);

      // Wind streaks (screen space)
      this.stormWindStreaks = [];
      for (let i = 0; i < 10; i++) {
        const img = this.add.image(Math.random() * w, Math.random() * h, 'wind_streak');
        img.setAlpha(0.20 + Math.random() * 0.10);
        img.setScale(0.65 + Math.random() * 0.75);
        img.setRotation((-0.15 + Math.random() * 0.3));
        img.setBlendMode(Phaser.BlendModes.SCREEN);
        this.stormOverlay.add(img);
        this.stormWindStreaks.push({ img, speed: 220 + Math.random() * 260, phase: Math.random() * 10 });
      }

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

      // Progress-based lighting: After-Asr ➜ warm sunset as you get closer to camp
      const finishX = (Rafiah.level.finish && typeof Rafiah.level.finish.x === 'number') ? Rafiah.level.finish.x : this.worldW;
      const progress = Rafiah.Utils.clamp(this.car.body.x / Math.max(1, finishX), 0, 1);
      this._updateLighting(progress, time, physicsOut);

      // Camera look-ahead (shows more of what's ahead at speed)
      this._updateCameraLookAhead(physicsOut);

      // Car shadow + tire tracks (depth cues)
      this._updateCarShadow();
      this._updateTireTracks(delta, physicsOut);

      // Nitro effects
      if (physicsOut.nitroJust) {
        Rafiah.Audio.playSfx('nitro');
        Rafiah.Particles.dust(this, this.car.body.x - 60, this.car.body.y + 30, { count: 10, scale: 1.0, life: 620 });
        if (!Rafiah.reducedMotion) this.cameras.main.shake(120, 0.002);
        this.events.emit('nitro', { active: true });

        // Speed lines flash (2026 polish)
        this._flashSpeedLines();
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
      // Clouds drift slower than the world
      if (this.clouds) this.clouds.tilePositionX = sx * 0.08 + time * 0.012;

      // Haze reacts to speed (subtle)
      const hazeBase = 0.035;
      const hazeBoost = Rafiah.Utils.clamp(physicsOut.speed / 12.5, 0, 1) * 0.04;
      if (this.haze) {
        this.haze.setAlpha(hazeBase + hazeBoost);
        this.haze.tilePositionX = sx * 0.12 + time * 0.02;
        this.haze.tilePositionY = time * 0.03;
      }

      // Sun rays slow rotation
      if (this.sunRays) this.sunRays.rotation = time * 0.00004;

      // Birds drift (screen space)
      this._updateBirds(time, delta);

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
          if (this.stormNoise) {
            this.stormNoise.tilePositionX += 6;
            this.stormNoise.tilePositionY += 3;
          }

          // Wind streak drift
          this._updateStormWind(delta);

          if (nowMs >= this.storm.endsAt) {
            this._endSandstorm();
          }
        }
      }

      // Landing / airtime scoring (clean crest)
      if (this.car.justLanded) {
        // A tiny squash-and-stretch (cartoon polish)
        this._squashCar();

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

      // Coin spin (small but high quality cue)
      this._updateCoins(delta);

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
          nitro: this._nitroHud(),
          progress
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

        // Tiny “cartoon bounce” (visual only)
        const wob = 1 + Math.sin((this.time.now * 0.01) + d.seed) * 0.03;
        d.img.setScale(0.9 * wob);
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
