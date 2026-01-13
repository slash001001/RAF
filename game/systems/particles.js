/* Rafiah.Particles — lightweight pooled particles (no Phaser particle emitters)
   - Dust puffs on accel/landing/boost
   - Coin poof on dog collision (FamilySafe)
   - Steam puff on kettle spill
   - Confetti at finish
*/
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  const DEFAULT_QUALITY = 1.0;

  function makeCanvasTexture(scene, key, w, h, drawFn) {
    const tex = scene.textures.createCanvas(key, w, h);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, w, h);
    drawFn(ctx, w, h);
    tex.refresh();
  }

  function randRange(a, b) { return a + Math.random() * (b - a); }

  const Pools = {}; // key -> sprite[]

  function getSprite(scene, key) {
    Pools[key] = Pools[key] || [];
    const pool = Pools[key];

    for (let i = 0; i < pool.length; i++) {
      const s = pool[i];
      if (!s.active) {
        s.setActive(true);
        s.setVisible(true);
        return s;
      }
    }

    // Create new sprite if pool exhausted
    const s = scene.add.image(0, 0, key);
    s.setActive(true);
    s.setVisible(true);
    s.setDepth(50);
    pool.push(s);
    return s;
  }

  function releaseSprite(s) {
    s.setActive(false);
    s.setVisible(false);
  }

  Rafiah.Particles = {
    quality: DEFAULT_QUALITY,

    init(scene) {
      // Dust texture (soft circle with outline)
      makeCanvasTexture(scene, 'p_dust', 64, 64, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w/2, h/2, 6, w/2, h/2, w/2);
        g.addColorStop(0, 'rgba(244,194,122,0.85)');
        g.addColorStop(0.6, 'rgba(244,194,122,0.45)');
        g.addColorStop(1, 'rgba(244,194,122,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w/2, h/2, w/2-2, 0, Math.PI*2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(w/2, h/2, w/2-6, 0, Math.PI*2);
        ctx.stroke();
      });

      // Coin poof (tiny spark)
      makeCanvasTexture(scene, 'p_spark', 32, 32, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w/2, h/2, 2, w/2, h/2, w/2);
        g.addColorStop(0, 'rgba(248,233,210,0.9)');
        g.addColorStop(0.7, 'rgba(244,194,122,0.6)');
        g.addColorStop(1, 'rgba(244,194,122,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w/2, h/2, w/2-2, 0, Math.PI*2);
        ctx.fill();
      });

      // Confetti rectangle
      makeCanvasTexture(scene, 'p_confetti', 18, 10, (ctx, w, h) => {
        ctx.fillStyle = 'rgba(46,134,171,0.95)'; // UI accent (can be tinted per particle)
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w-2, h-2);
      });

      // Steam puff
      makeCanvasTexture(scene, 'p_steam', 48, 48, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w/2, h/2, 4, w/2, h/2, w/2);
        g.addColorStop(0, 'rgba(248,233,210,0.7)');
        g.addColorStop(0.7, 'rgba(248,233,210,0.25)');
        g.addColorStop(1, 'rgba(248,233,210,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w/2, h/2, w/2-2, 0, Math.PI*2);
        ctx.fill();
      });

      // Ensure a few warm-up sprites exist (avoid first-spawn spikes)
      for (let i = 0; i < 10; i++) {
        const s = getSprite(scene, 'p_dust');
        releaseSprite(s);
      }
    },

    setQuality(q) {
      this.quality = Rafiah.Utils.clamp(q, 0.25, 1.0);
    },

    // Dust puff
    dust(scene, x, y, opts) {
      const o = opts || {};
      const count = Math.max(1, Math.floor((o.count || 4) * this.quality));
      const spread = o.spread || 18;
      const baseScale = o.scale || 0.9;
      const life = o.life || 420;

      for (let i = 0; i < count; i++) {
        const s = getSprite(scene, 'p_dust');
        s.setPosition(x + randRange(-spread, spread), y + randRange(-spread*0.3, spread*0.3));
        s.setRotation(randRange(0, Math.PI*2));
        s.setAlpha(0.9);
        s.setScale(baseScale * randRange(0.6, 1.2));
        s.setDepth(o.depth || 30);
        if (o.tint !== undefined && o.tint !== null) { s.setTint(o.tint); } else { s.clearTint(); }

        const vx = randRange(-0.6, 0.6);
        const vy = randRange(-1.2, -0.2);

        scene.tweens.add({
          targets: s,
          x: s.x + vx * 60,
          y: s.y + vy * 60,
          alpha: 0,
          scale: s.scale * 1.6,
          duration: life,
          ease: 'Cubic.Out',
          onComplete: () => { s.clearTint(); releaseSprite(s); }
        });
      }
    },

    // Coin/safe poof (sparkles)
    coinPoof(scene, x, y) {
      const count = Math.max(4, Math.floor(8 * this.quality));
      for (let i = 0; i < count; i++) {
        const s = getSprite(scene, 'p_spark');
        s.setPosition(x + randRange(-10, 10), y + randRange(-10, 10));
        s.setRotation(randRange(0, Math.PI*2));
        s.setAlpha(0.9);
        s.setScale(randRange(0.6, 1.2));
        s.setDepth(35);

        const vx = randRange(-1.4, 1.4);
        const vy = randRange(-1.8, -0.4);

        scene.tweens.add({
          targets: s,
          x: s.x + vx * 80,
          y: s.y + vy * 80,
          alpha: 0,
          scale: s.scale * 0.5,
          duration: 520,
          ease: 'Quad.Out',
          onComplete: () => { s.clearTint(); releaseSprite(s); }
        });
      }
    },

    // Steam puff
    steam(scene, x, y) {
      const count = Math.max(1, Math.floor(2 * this.quality));
      for (let i = 0; i < count; i++) {
        const s = getSprite(scene, 'p_steam');
        s.setPosition(x + randRange(-6, 6), y + randRange(-6, 6));
        s.setRotation(randRange(0, Math.PI*2));
        s.setAlpha(0.75);
        s.setScale(randRange(0.8, 1.2));
        s.setDepth(40);

        scene.tweens.add({
          targets: s,
          y: s.y - randRange(30, 46),
          alpha: 0,
          scale: s.scale * 1.6,
          duration: 700,
          ease: 'Sine.Out',
          onComplete: () => { s.clearTint(); releaseSprite(s); }
        });
      }
    },

    // Confetti burst
    confetti(scene, x, y) {
      const count = Math.max(12, Math.floor(22 * this.quality));
      for (let i = 0; i < count; i++) {
        const s = getSprite(scene, 'p_confetti');
        s.setPosition(x + randRange(-18, 18), y + randRange(-8, 8));
        s.setRotation(randRange(0, Math.PI*2));
        s.setAlpha(1);
        s.setScale(randRange(0.7, 1.2));
        s.setDepth(80);
        // Random tint without "style palette lock"
        s.setTint(Math.floor(randRange(0x777777, 0xFFFFFF)));

        const vx = randRange(-2.0, 2.0);
        const vy = randRange(-3.0, -1.0);
        const rot = randRange(-0.3, 0.3);

        scene.tweens.add({
          targets: s,
          x: s.x + vx * 140,
          y: s.y + vy * 140,
          rotation: s.rotation + rot * 10,
          alpha: 0,
          duration: randRange(900, 1200),
          ease: 'Quad.Out',
          onComplete: () => {
            s.clearTint();
            releaseSprite(s);
          }
        });
      }
    }
  };
})();
