/* Rafiah Dune Adventure — single-level dune driving (Phaser 3 + Matter)
   Authoring: generated project scaffold (2026-style procedural art + local flavor)
   Run: open index.html (online to load Phaser CDN). */

(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  Rafiah.VERSION = '12.2025';

  // -----------------------------
  // Embedded fallbacks (used if fetch/XHR fails under file://)
  // -----------------------------
  Rafiah.Embedded = {
    config: {
      difficulty: 'normal',
      mode: { familySafe: true, arcadeCartoon: false },
      audio: { music: true, sfx: true, volume: 0.9 },
      vehicle: 'gmc',
      nitro: { durationSec: 1.25, cooldownSec: 4.0, boostTorque: 1.65, maxSpeedMul: 1.10 },
      sandstorm: { enabled: true, minSec: 25, maxSec: 45, durationSec: 4 },
      mobile: { buttons: true }
    },
    level: null,  // loaded below (inline copy)
    i18n: { ar: null, en: null } // loaded below
  };

  // Inline copy of /levels/level_rafiah.json (kept in sync with the file).
  Rafiah.Embedded.level = {
    spawn: { x: 60, y: 340, vehicle: 'gmc' },
    finish: { x: 2550, y: 320 },
    checkpoints: [900, 1650],
    softSand: [{ from: 820, to: 1040 }, { from: 1780, to: 1930 }],
    dogs: [
      { path: [[1300, 330], [1460, 330]], speed: 60 },
      { path: [[2000, 325], [2140, 325]], speed: 60 }
    ],
    camels: [{ x: 1200, y: 300, parallax: 0.85 }, { x: 2100, y: 300, parallax: 0.85 }],
    coins: [300, 340, 520, 560, 880, 1200, 1400, 1420, 1440, 1600, 1900, 2300],
    food_spots: [
      { brand: 'shalimar', x: 980, y: 340 },
      { brand: 'albaik', x: 1620, y: 335 },
      { brand: 'zad', x: 2100, y: 330 }
    ],
    signs: [
      { x: 260, text_key: 'sign.rafiah12' },
      { x: 1100, text_key: 'sign.sand_warning' },
      { x: 1500, text_key: 'sign.no_drifting' },
      { x: 1580, text_key: 'sign.albaik' },
      { x: 940, text_key: 'sign.shalimar' },
      { x: 2060, text_key: 'sign.zad' }
    ],
    terrain: [
      { x: 0, y: 360 }, { x: 180, y: 350 }, { x: 360, y: 330 }, { x: 540, y: 345 },
      { x: 720, y: 365 }, { x: 900, y: 340 }, { x: 1080, y: 350 }, { x: 1260, y: 320 },
      { x: 1440, y: 335 }, { x: 1620, y: 315 }, { x: 1800, y: 345 }, { x: 1980, y: 355 },
      { x: 2160, y: 330 }, { x: 2340, y: 335 }, { x: 2520, y: 320 }, { x: 2800, y: 340 }
    ],
    sandstorm: { enabled: true, minSec: 25, maxSec: 45, durationSec: 4 }
  };

  // Inline copy of i18n files (kept in sync with /i18n/*.json)
  Rafiah.Embedded.i18n.ar = {
    "menu.start": "ابدأ الطعيس",
    "menu.resume": "استمرار",
    "menu.restart": "إعادة",
    "menu.settings": "الإعدادات",
    "menu.audio": "الصوت",
    "menu.reduced_motion": "تقليل الحركة",
    "menu.language": "اللغة",
    "menu.mode": "الوضع",
    "menu.family": "عائلي",
    "menu.arcade": "أركيد كرتوني",
    "menu.vehicle": "السيارة",
    "menu.vehicle.gmc": "جمس GMC",
    "menu.vehicle.prado": "برادو",
    "menu.vehicle.locked": "مقفلة",
    "hud.speed": "السرعة",
    "hud.score": "النقاط",
    "hud.combo": "كومبو",
    "hud.nitro": "نايترو",
    "toast.kettle": "انكب الشاي 😅",
    "toast.checkpoint": "تم الحفظ — نقطة",
    "toast.sandstorm": "عاصفة رملية!",
    "toast.motion_on": "تقليل الحركة: تشغيل",
    "toast.motion_off": "تقليل الحركة: إيقاف",
    "toast.storm_bonus": "نجّيت العاصفة +30",
    "toast.food.shalimar": "شاليمار — شاورما على الصاج",
    "toast.food.albaik": "البيك قدّام!",
    "toast.food.zad": "زاد السلطان",
    "finish.text": "وين الملح؟",
    "finish.rank": "رتبتك",
    "rank.S": "S",
    "rank.A": "A",
    "rank.B": "B",
    "rank.C": "C",
    "sign.rafiah12": "الرافعية ← 12 كم",
    "sign.sand_warning": "انتبه: رمل متحرك",
    "sign.no_drifting": "ممنوع التفحيط 😅",
    "sign.albaik": "البيك ⟶",
    "sign.shalimar": "شاليمار ⟶",
    "sign.zad": "زاد السلطان ⟶",
    "ui.pause": "إيقاف مؤقت",
    "ui.mute": "كتم",
    "ui.unmute": "تشغيل",
    "ui.on": "تشغيل",
    "ui.off": "إيقاف",
    "ui.continue": "كمّل",
    "ui.finish": "وصلت المخيم!",
    "ui.tap": "اضغط للبدء"
  };

  Rafiah.Embedded.i18n.en = {
    "menu.start": "Start Dune Run",
    "menu.resume": "Resume",
    "menu.restart": "Restart",
    "menu.settings": "Settings",
    "menu.audio": "Audio",
    "menu.reduced_motion": "Reduced Motion",
    "menu.language": "Language",
    "menu.mode": "Mode",
    "menu.family": "Family Safe",
    "menu.arcade": "Arcade Cartoon",
    "menu.vehicle": "Vehicle",
    "menu.vehicle.gmc": "GMC",
    "menu.vehicle.prado": "Prado",
    "menu.vehicle.locked": "Locked",
    "hud.speed": "Speed",
    "hud.score": "Score",
    "hud.combo": "Combo",
    "hud.nitro": "Nitro",
    "toast.kettle": "Tea spilled 😅",
    "toast.checkpoint": "Checkpoint saved",
    "toast.sandstorm": "Sandstorm!",
    "toast.motion_on": "Reduced Motion: ON",
    "toast.motion_off": "Reduced Motion: OFF",
    "toast.storm_bonus": "Survived storm +30",
    "toast.food.shalimar": "Shalimar — sizzling shawarma",
    "toast.food.albaik": "Albaik ahead!",
    "toast.food.zad": "Zad Al Sultan",
    "finish.text": "Where’s the salt?",
    "finish.rank": "Rank",
    "rank.S": "S",
    "rank.A": "A",
    "rank.B": "B",
    "rank.C": "C",
    "sign.rafiah12": "Rafiah ← 12 km",
    "sign.sand_warning": "Warning: soft sand",
    "sign.no_drifting": "No drifting 😅",
    "sign.albaik": "Albaik ⟶",
    "sign.shalimar": "Shalimar ⟶",
    "sign.zad": "Zad ⟶",
    "ui.pause": "Paused",
    "ui.mute": "Mute",
    "ui.unmute": "Unmute",
    "ui.on": "On",
    "ui.off": "Off",
    "ui.continue": "Continue",
    "ui.finish": "Camp reached!",
    "ui.tap": "Tap to start"
  };

  // -----------------------------
  // Storage helpers
  // -----------------------------
  Rafiah.Storage = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        if (v === null || v === undefined) return fallback;
        return JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
    }
  };

  // -----------------------------
  // Small utilities
  // -----------------------------
  Rafiah.Utils = {
    clamp(v, a, b) { return Math.max(a, Math.min(b, v)); },
    lerp(a, b, t) { return a + (b - a) * t; },
    // Catmull-Rom interpolation for smooth terrain sampling
    catmullRom(p0, p1, p2, p3, t) {
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * (
        (2 * p1) +
        (-p0 + p2) * t +
        (2*p0 - 5*p1 + 4*p2 - p3) * t2 +
        (-p0 + 3*p1 - 3*p2 + p3) * t3
      );
    },
    // Given level.terrain points sorted by x, returns y at x (smooth).
    sampleTerrainY(terrain, x) {
      if (!terrain || terrain.length < 2) return 360;
      // clamp to range
      if (x <= terrain[0].x) return terrain[0].y;
      if (x >= terrain[terrain.length - 1].x) return terrain[terrain.length - 1].y;

      // find segment index
      let i = 0;
      while (i < terrain.length - 1 && terrain[i+1].x < x) i++;
      const p1 = terrain[i];
      const p2 = terrain[i+1];
      const t = (x - p1.x) / (p2.x - p1.x);

      // pick p0/p3 for catmull
      const p0 = terrain[Math.max(0, i - 1)];
      const p3 = terrain[Math.min(terrain.length - 1, i + 2)];
      const y = Rafiah.Utils.catmullRom(p0.y, p1.y, p2.y, p3.y, t);
      return y;
    },
    // Smoothed sample points for collision segments
    buildTerrainSamples(terrain, step) {
      const samples = [];
      const startX = terrain[0].x;
      const endX = terrain[terrain.length - 1].x;
      for (let x = startX; x <= endX; x += step) {
        samples.push({ x, y: Rafiah.Utils.sampleTerrainY(terrain, x) });
      }
      samples.push({ x: endX, y: Rafiah.Utils.sampleTerrainY(terrain, endX) });
      return samples;
    },
    isTouchDevice() {
      return (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
    }
  };

  // -----------------------------
  // JSON loader (safe fallback for file://)
  // -----------------------------
  Rafiah.loadJSON = async function (url, fallback) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      return fallback;
    }
  };

  // -----------------------------
  // i18n
  // -----------------------------
  Rafiah.I18N = {
    lang: 'ar',
    dict: { ar: Rafiah.Embedded.i18n.ar, en: Rafiah.Embedded.i18n.en },
    setLang(lang) {
      this.lang = (lang === 'en') ? 'en' : 'ar';
      Rafiah.Storage.set('rafiah_lang', this.lang);
    },
    t(key) {
      const d = this.dict[this.lang] || {};
      return (d && d[key]) ? d[key] : key;
    },
    isRTL() { return this.lang === 'ar'; }
  };

  // -----------------------------
  // Boot
  // -----------------------------
  Rafiah.boot = async function () {
    // Load overrides when possible
    Rafiah.config = await Rafiah.loadJSON('./config.json', Rafiah.Embedded.config);
    Rafiah.level = await Rafiah.loadJSON('./levels/level_rafiah.json', Rafiah.Embedded.level);

    // Load i18n (optional override)
    const ar = await Rafiah.loadJSON('./i18n/ar.json', Rafiah.Embedded.i18n.ar);
    const en = await Rafiah.loadJSON('./i18n/en.json', Rafiah.Embedded.i18n.en);
    Rafiah.I18N.dict = { ar, en };

    // Apply persisted settings
    const savedLang = Rafiah.Storage.get('rafiah_lang', 'ar');
    Rafiah.I18N.setLang(savedLang);

    const unlocked = Rafiah.Storage.get('rafiah_unlocked_prado', false);
    Rafiah.unlockedPrado = !!unlocked;

    const savedVehicle = Rafiah.Storage.get('rafiah_vehicle', Rafiah.config.vehicle || 'gmc');
    Rafiah.config.vehicle = savedVehicle;

    const savedAudio = Rafiah.Storage.get('rafiah_audio', null);
    if (savedAudio && typeof savedAudio === 'object') {
      Rafiah.config.audio = Object.assign({}, Rafiah.config.audio, savedAudio);
    }

    const savedMode = Rafiah.Storage.get('rafiah_mode', null);
    if (savedMode && typeof savedMode === 'object') {
      Rafiah.config.mode = Object.assign({}, Rafiah.config.mode, savedMode);
    }

    const savedMotion = Rafiah.Storage.get('rafiah_reduced_motion', false);
    Rafiah.reducedMotion = !!savedMotion;

    // Input state (shared by scenes)
    Rafiah.Input = {
      left: false, right: false, up: false, down: false,
      nitro: false, handbrake: false,
      mobile: { left: false, right: false, up: false, down: false, nitro: false, handbrake: false },
      // UI-injected
      pausePressed: false
    };

    // Phaser game config
    const gameConfig = {
      type: Phaser.AUTO,
      backgroundColor: '#0b0f14',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1280,
        height: 720
      },
      fps: { target: 60, forceSetTimeOut: true },
      physics: {
        default: 'matter',
        matter: {
          gravity: { y: 1.0 },
          // debug: true
        }
      },
      scene: [
        window.Rafiah.PreloadScene,
        window.Rafiah.LevelScene,
        window.Rafiah.UIScene
      ]
    };

    Rafiah.game = new Phaser.Game(gameConfig);
  };

  // Wait until Phaser is available (CDN loaded)
  function waitForPhaserAndBoot() {
    if (typeof Phaser === 'undefined') {
      setTimeout(waitForPhaserAndBoot, 50);
      return;
    }
    Rafiah.boot();
  }

  waitForPhaserAndBoot();
})();
