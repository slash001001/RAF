/* Rafiah.Physics — Matter-based car helper (body + wheels + suspension constraints)
   NOTE: This is tuned for "game feel" more than strict vehicle simulation.
*/
(function () {
  'use strict';

  window.Rafiah = window.Rafiah || {};
  const Rafiah = window.Rafiah;

  function sign(v) { return v < 0 ? -1 : 1; }

  Rafiah.Physics = {
    createCar(scene, x, y, vehicleKey) {
      const Matter = Phaser.Physics.Matter.Matter;

      const bodyW = 180;
      const bodyH = 70;
      const wheelR = 26;
      const wheelBase = 120;
      const cgLower = 10;

      const spriteKey = (vehicleKey === 'prado') ? 'prado' : 'gmc';

      // Main body sprite is the visual.
      const car = scene.matter.add.sprite(x, y, spriteKey, 0, {
        restitution: 0.04,
        friction: 0.05,
        frictionAir: 0.02
      });

      car.setOrigin(0.5, 0.65); // puts body lower-ish in frame for better wheel alignment
      car.setScale(0.55);

      car.setBody({
        type: 'rectangle',
        width: bodyW,
        height: bodyH
      }, {
        chamfer: { radius: 18 }
      });

      // Masses
      Matter.Body.setMass(car.body, 6.0);

      // Lower center of mass slightly (helps stability)
      try {
        Matter.Body.setCentre(car.body, { x: 0, y: cgLower }, true);
      } catch (e) {
        // If not available, ignore (still playable).
      }

      car.body.label = 'carBody';

      // Wheels: physics-only (hidden). If you want visible wheels, setVisible(true).
      const wheelOffsetY = 42;

      const wheelL = scene.matter.add.image(x - wheelBase / 2, y + wheelOffsetY, 'wheel', null, {
        restitution: 0.04,
        friction: 0.9,
        frictionAir: 0.02
      });
      wheelL.setCircle(wheelR);
      Matter.Body.setMass(wheelL.body, 1.4);
      wheelL.body.label = 'wheelL';
      wheelL.setVisible(false);

      const wheelRImg = scene.matter.add.image(x + wheelBase / 2, y + wheelOffsetY, 'wheel', null, {
        restitution: 0.04,
        friction: 0.9,
        frictionAir: 0.02
      });
      wheelRImg.setCircle(wheelR);
      Matter.Body.setMass(wheelRImg.body, 1.4);
      wheelRImg.body.label = 'wheelR';
      wheelRImg.setVisible(false);

      // Suspension constraints
      const stiffness = 0.21;
      const damping = 0.23;

      const c1 = scene.matter.add.constraint(car.body, wheelL.body, 0, stiffness, {
        pointA: { x: -wheelBase / 2, y: wheelOffsetY - 6 },
        pointB: { x: 0, y: 0 },
        damping
      });
      const c2 = scene.matter.add.constraint(car.body, wheelRImg.body, 0, stiffness, {
        pointA: { x: wheelBase / 2, y: wheelOffsetY - 6 },
        pointB: { x: 0, y: 0 },
        damping
      });

      // Small axle constraint reduces wheel spread jitter
      const axle = scene.matter.add.constraint(wheelL.body, wheelRImg.body, wheelBase, 0.02, { damping: 0.05 });

      return {
        vehicle: (vehicleKey === 'prado') ? 'prado' : 'gmc',
        spriteKey,
        body: car,
        wheelL,
        wheelR: wheelRImg,
        constraints: [c1, c2, axle],
        grounded: false,
        justLanded: false,
        airTimeMs: 0,
        lastAirTimeMs: 0,
        inAir: false,
        lastLandAt: 0,
        lastAnim: '',
        // Nitro
        nitroActiveMs: 0,
        nitroCooldownMs: 0,
        // Handbrake
        handbrakeMs: 0,
        // For dynamic input edge detection
        prevThrottle: 0,
        // Kettle stability
        stability: 0
      };
    },

    getSpeed(carObj) {
      const v = carObj.body.body.velocity;
      // Matter velocity isn't exactly px/s, but we treat it as "m/s-ish" and display km/h = *3.6.
      return Math.sqrt(v.x * v.x + v.y * v.y);
    },

    setGrounded(carObj, grounded) {
      carObj.grounded = grounded;
    },

    respawn(carObj, x, y) {
      const Matter = Phaser.Physics.Matter.Matter;
      Matter.Body.setPosition(carObj.body.body, { x, y });
      Matter.Body.setVelocity(carObj.body.body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(carObj.body.body, 0);
      Matter.Body.setAngle(carObj.body.body, 0);

      Matter.Body.setPosition(carObj.wheelL.body, { x: x - 60, y: y + 42 });
      Matter.Body.setVelocity(carObj.wheelL.body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(carObj.wheelL.body, 0);

      Matter.Body.setPosition(carObj.wheelR.body, { x: x + 60, y: y + 42 });
      Matter.Body.setVelocity(carObj.wheelR.body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(carObj.wheelR.body, 0);

      carObj.inAir = false;
      carObj.airTimeMs = 0;
      carObj.lastAirTimeMs = 0;
      carObj.justLanded = false;
      carObj.handbrakeMs = 0;
      carObj.nitroActiveMs = 0;
      // keep cooldown as-is
      carObj.stability = 0;
    },

    update(carObj, input, deltaMs, config, env) {
      const Matter = Phaser.Physics.Matter.Matter;
      const body = carObj.body.body;
      const wheelL = carObj.wheelL.body;
      const wheelR = carObj.wheelR.body;

      const dt = Math.max(0.001, deltaMs / 1000);

      // --- Nitro state
      if (carObj.nitroActiveMs > 0) {
        carObj.nitroActiveMs -= deltaMs;
        if (carObj.nitroActiveMs <= 0) carObj.nitroActiveMs = 0;
      }
      if (carObj.nitroCooldownMs > 0) {
        carObj.nitroCooldownMs -= deltaMs;
        if (carObj.nitroCooldownMs <= 0) carObj.nitroCooldownMs = 0;
      }

      const boostMul = (carObj.nitroActiveMs > 0) ? config.nitro.boostTorque : 1.0;
      const maxSpeedMul = (carObj.nitroActiveMs > 0) ? config.nitro.maxSpeedMul : 1.0;

      // --- Inputs
      const throttle = input.up ? 1 : 0;
      const brake = input.down ? 1 : 0;
      const tilt = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const wantNitro = !!input.nitro;
      const wantHandbrake = !!input.handbrake;

      // Nitro activation (edge)
      if (wantNitro && carObj.nitroCooldownMs <= 0 && carObj.nitroActiveMs <= 0) {
        carObj.nitroActiveMs = config.nitro.durationSec * 1000;
        carObj.nitroCooldownMs = config.nitro.cooldownSec * 1000;
        carObj._nitroJustActivated = true;
      } else {
        carObj._nitroJustActivated = false;
      }

      // Handbrake
      if (wantHandbrake && carObj.handbrakeMs <= 0) {
        carObj.handbrakeMs = 500;
        wheelL.friction = 2.2;
        wheelR.friction = 2.2;
        carObj._handbrakeJust = true;
      } else {
        carObj._handbrakeJust = false;
      }
      if (carObj.handbrakeMs > 0) {
        carObj.handbrakeMs -= deltaMs;
        if (carObj.handbrakeMs <= 0) {
          carObj.handbrakeMs = 0;
          wheelL.friction = 0.9;
          wheelR.friction = 0.9;
        }
      }

      // --- Engine force (applied to body)
      const baseTorque = 0.0028;
      const maxSpeed = 12.5 * maxSpeedMul;

      const speed = this.getSpeed(carObj);

      // Soft sand drag
      const inSoftSand = !!(env && env.inSoftSand);

      if (inSoftSand) {
        // extra drag (air resistance)
        body.frictionAir = 0.04 + 0.002;
      } else {
        body.frictionAir = 0.02;
      }

      // Apply throttle if under maxSpeed
      if (throttle > 0 && speed < maxSpeed) {
        // Uphill torque drop: uphill means nose-up (negative rotation)
        const angle = body.angle; // radians, clockwise positive
        const uphill = Math.max(0, -angle);
        const drop = Math.max(0.4, 1.0 - 0.12 * uphill);

        const forceX = baseTorque * boostMul * drop * (inSoftSand ? 0.86 : 1.0);
        Matter.Body.applyForce(body, body.position, { x: forceX, y: 0 });
      }

      // Light braking: apply opposite force and a bit of damping
      if (brake > 0) {
        const vx = body.velocity.x;
        const fx = -sign(vx) * 0.0016;
        Matter.Body.applyForce(body, body.position, { x: fx, y: 0 });
      }

      // Tilt torque (more effective in air)
      const tiltTorque = carObj.grounded ? 0.00006 : 0.00018;
      if (tilt !== 0) {
        Matter.Body.applyTorque(body, tiltTorque * tilt);
      }

      // Hard clamp max speed
      if (speed > maxSpeed) {
        const v = body.velocity;
        const s = speed || 0.0001;
        const scale = maxSpeed / s;
        Matter.Body.setVelocity(body, { x: v.x * scale, y: v.y * scale });
      }

      // Track in-air time
      if (!carObj.grounded) {
        carObj.inAir = true;
        carObj.airTimeMs += deltaMs;
      } else {
        if (carObj.inAir) {
          // just landed
          carObj.lastAirTimeMs = carObj.airTimeMs;
          carObj.justLanded = true;
          carObj.lastLandAt = performance.now ? performance.now() : Date.now();
        } else {
          carObj.justLanded = false;
        }
        carObj.inAir = false;
        carObj.airTimeMs = 0;
      }

      // Wheel spin (for feel, even if hidden)
      const spin = throttle > 0 ? 0.18 : 0.06;
      Matter.Body.setAngularVelocity(wheelL, wheelL.angularVelocity + spin * throttle);
      Matter.Body.setAngularVelocity(wheelR, wheelR.angularVelocity + spin * throttle);

      // Save edge throttle
      carObj._throttleEdge = (throttle > 0 && carObj.prevThrottle === 0);
      carObj.prevThrottle = throttle;

      return {
        speed,
        throttle,
        brake,
        tilt,
        inSoftSand,
        nitroJust: carObj._nitroJustActivated,
        handbrakeJust: carObj._handbrakeJust,
        throttleEdge: carObj._throttleEdge
      };
    }
  };
})();
