/* Rafiah.Audio — simple audio router with toggles and loops (placeholder mp3s)
   NOTE: Audio will start only after user interaction due to browser policies.
*/
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  const SFX_KEYS = [
    'engine_idle',
    'engine_rev',
    'nitro',
    'skid',
    'coin',
    'checkpoint',
    'kettle_spill',
    'dog_bark',
    'sandstorm',
    'sizzling',
    'cheer',
    'sheela_loop'
  ];

  Rafiah.Audio = {
    inited: false,
    muted: false,
    music: true,
    sfx: true,
    volume: 0.9,

    sounds: {},

    init(scene) {
      if (this.inited) return;
      this.inited = true;

      this.music = !!Rafiah.config.audio.music;
      this.sfx = !!Rafiah.config.audio.sfx;
      this.volume = typeof Rafiah.config.audio.volume === 'number' ? Rafiah.config.audio.volume : 0.9;

      // Create sound instances (lazy if not loaded yet is ok; Phaser resolves on play)
      for (const k of SFX_KEYS) {
        this.sounds[k] = scene.sound.add(k, { volume: 0.5, loop: false });
      }

      // Loops
      this.sounds.engine_idle.loop = true;
      this.sounds.sheela_loop.loop = true;
      this.sounds.sandstorm.loop = true;

      // Initial levels (rough)
      this.sounds.engine_idle.setVolume(0.12 * this.volume);
      this.sounds.sheela_loop.setVolume(0.08 * this.volume);
      this.sounds.sandstorm.setVolume(0.06 * this.volume);
    },

    persist() {
      Rafiah.Storage.set('rafiah_audio', {
        music: this.music,
        sfx: this.sfx,
        volume: this.volume
      });
      Rafiah.config.audio.music = this.music;
      Rafiah.config.audio.sfx = this.sfx;
      Rafiah.config.audio.volume = this.volume;
    },

    setMuted(muted) {
      this.muted = !!muted;
      for (const k in this.sounds) {
        this.sounds[k].setMute(this.muted);
      }
    },

    setMusicEnabled(enabled) {
      this.music = !!enabled;
      this.persist();
      if (!this.music) {
        this.stopMusic();
      }
    },

    setSfxEnabled(enabled) {
      this.sfx = !!enabled;
      this.persist();
    },

    setVolume(vol) {
      this.volume = Rafiah.Utils.clamp(vol, 0, 1);
      this.persist();
      // re-apply baseline volumes
      if (this.sounds.engine_idle) this.sounds.engine_idle.setVolume(0.12 * this.volume);
      if (this.sounds.sheela_loop) this.sounds.sheela_loop.setVolume(0.08 * this.volume);
      if (this.sounds.sandstorm) this.sounds.sandstorm.setVolume(0.06 * this.volume);
    },

    // --- Playback helpers
    playSfx(key) {
      if (!this.sfx || this.muted) return;
      const s = this.sounds[key];
      if (!s) return;
      // allow overlapping quick sfx by restart
      s.stop();
      s.play();
    },

    // Engine idle loop (start on level start)
    startEngine() {
      const s = this.sounds.engine_idle;
      if (!s || this.muted) return;
      if (!s.isPlaying) s.play();
    },

    stopEngine() {
      const s = this.sounds.engine_idle;
      if (s && s.isPlaying) s.stop();
    },

    startMusic() {
      if (!this.music || this.muted) return;
      const s = this.sounds.sheela_loop;
      if (!s) return;
      if (!s.isPlaying) s.play();
    },

    stopMusic() {
      const s = this.sounds.sheela_loop;
      if (s && s.isPlaying) s.stop();
    },

    startSandstorm() {
      const s = this.sounds.sandstorm;
      if (!s || this.muted) return;
      if (!s.isPlaying) s.play();
    },

    stopSandstorm() {
      const s = this.sounds.sandstorm;
      if (s && s.isPlaying) s.stop();
    },

    // Dynamic engine feedback (very lightweight)
    updateEngine(throttle, speed) {
      // Use engine_rev as an accent on bursts.
      if (!this.sfx || this.muted) return;

      const rev = this.sounds.engine_rev;
      if (!rev) return;

      // Trigger rev occasionally when throttle + speed are up
      if (throttle > 0.5 && speed > 4.0) {
        if (!this._revCooldown) this._revCooldown = 0;
        this._revCooldown -= 1;
        if (this._revCooldown <= 0) {
          rev.stop();
          rev.setVolume(0.12 * this.volume);
          rev.play();
          this._revCooldown = 20; // ~ every 20 frames at 60fps
        }
      }
    }
  };
})();
