import * as THREE from 'three';

const DEG = Math.PI / 180;

const MAX_SPEED = 8;
const GROUND_ACCEL = 45;
const AIR_ACCEL = 14;
const GROUND_DECEL = 55;
const JUMP_SPEED = 8.5;
const GRAVITY_UP = -18; // lighter on the way up = slightly floaty apex
const GRAVITY_DOWN = -26;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER = 0.12;

const SKIN = 0xf0c095;
const JACKET = 0xe0623d;
const PANTS = 0x4a5568;
const BOOTS = 0x5a3d28;
const CAP = 0xc94f4f;
const PACK = 0x8a5a33;
const DARK = 0x2b2530;

function mat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
}

function box(w, h, d, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = true;
  return m;
}

export class PlayerController {
  constructor(world, RAPIER, scene, spawn) {
    this.world = world;

    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z)
    );
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35), this.body);

    this.controller = world.createCharacterController(0.08);
    this.controller.enableAutostep(0.45, 0.3, true);
    this.controller.enableSnapToGround(0.45);
    this.controller.setMaxSlopeClimbAngle(55 * DEG);
    this.controller.setMinSlopeSlideAngle(60 * DEG);

    this.velocity = new THREE.Vector3();
    this.grounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;

    // Positions from the last two physics steps, for render interpolation.
    this.prevPos = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.currPos = this.prevPos.clone();
    this.targetYaw = 0;
    this.faceLockTimer = 0;

    this.runPhase = 0;
    this.idleTime = 0;

    this.mesh = this.buildMesh();
    this.mesh.position.copy(this.currPos);
    scene.add(this.mesh);
  }

  // A little low-poly courier assembled from primitives.
  // Mesh origin sits at the capsule center; feet are at local y = -0.9.
  buildMesh() {
    const root = new THREE.Group();
    const visual = new THREE.Group();
    root.add(visual);

    const jacketMat = mat(JACKET);
    const skinMat = mat(SKIN);
    const pantsMat = mat(PANTS);
    const bootsMat = mat(BOOTS);
    const darkMat = mat(DARK);

    const torso = box(0.5, 0.6, 0.3, jacketMat);
    torso.position.y = 0.17;
    this.torsoBaseY = 0.17;

    const pack = box(0.3, 0.36, 0.16, mat(PACK));
    pack.position.set(0, 0.2, -0.26);

    // Head: skull, eyes, cap with a brim.
    const head = new THREE.Group();
    head.position.y = 0.68;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), skinMat);
    skull.castShadow = true;
    const eyeGeo = new THREE.SphereGeometry(0.032, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, darkMat);
    const eyeR = new THREE.Mesh(eyeGeo, darkMat);
    eyeL.position.set(-0.075, 0.02, 0.185);
    eyeR.position.set(0.075, 0.02, 0.185);
    const capMat = mat(CAP);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.13, 10), capMat);
    capTop.position.y = 0.14;
    capTop.castShadow = true;
    const brim = box(0.3, 0.045, 0.18, capMat);
    brim.position.set(0, 0.1, 0.24);
    head.add(skull, eyeL, eyeR, capTop, brim);

    // Legs pivot at the hip so rotation.x reads as a stride.
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(0.13 * side, -0.12, 0);
      const pant = box(0.17, 0.5, 0.2, pantsMat);
      pant.position.y = -0.26;
      const boot = box(0.18, 0.2, 0.27, bootsMat);
      boot.position.set(0, -0.64, 0.03);
      leg.add(pant, boot);
      return leg;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    // Arms pivot at the shoulder; the right hand carries the blaster so
    // the whole arm aims when firing.
    const makeArm = (side, withBlaster) => {
      const arm = new THREE.Group();
      arm.position.set(0.33 * side, 0.42, 0);
      const sleeve = box(0.14, 0.42, 0.16, jacketMat);
      sleeve.position.y = -0.21;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), skinMat);
      hand.position.y = -0.46;
      hand.castShadow = true;
      arm.add(sleeve, hand);
      if (withBlaster) {
        const blaster = box(0.11, 0.36, 0.11, darkMat);
        blaster.position.set(0, -0.6, 0.05);
        const tip = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.1, 0.07),
          new THREE.MeshBasicMaterial({ color: 0xffd35c, toneMapped: false })
        );
        tip.position.set(0, -0.82, 0.05);
        arm.add(blaster, tip);
      }
      return arm;
    };
    const armL = makeArm(-1, false);
    const armR = makeArm(1, true);

    visual.add(torso, pack, head, legL, legR, armL, armR);
    this.parts = { visual, torso, head, legL, legR, armL, armR };
    return root;
  }

  fixedUpdate(dt, input, camera) {
    // Camera-relative move direction on the XZ plane.
    const axes = input.moveAxes();
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x).negate();

    const wishDir = new THREE.Vector3()
      .addScaledVector(forward, -axes.z)
      .addScaledVector(right, axes.x);
    if (wishDir.lengthSq() > 1) wishDir.normalize();

    // Horizontal: accelerate toward the wished velocity, decelerate when idle.
    const horiz = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
    if (wishDir.lengthSq() > 0.001) {
      const accel = this.grounded ? GROUND_ACCEL : AIR_ACCEL;
      const target = wishDir.clone().multiplyScalar(MAX_SPEED);
      const delta = target.sub(horiz);
      const maxStep = accel * dt;
      if (delta.length() > maxStep) delta.setLength(maxStep);
      horiz.add(delta);
    } else if (this.grounded) {
      const drop = GROUND_DECEL * dt;
      const speed = horiz.length();
      horiz.setLength(Math.max(0, speed - drop));
    }
    this.velocity.x = horiz.x;
    this.velocity.z = horiz.z;

    // Jumping with a small coyote window and input buffer.
    if (input.consumePress('Space')) this.jumpBufferTimer = JUMP_BUFFER;
    if (this.jumpBufferTimer > 0 && (this.grounded || this.coyoteTimer > 0)) {
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    // Gravity: lighter going up than coming down.
    if (this.grounded && this.velocity.y < 0) {
      this.velocity.y = -1; // keep the controller pressed onto slopes
    } else {
      this.velocity.y += (this.velocity.y > 0 ? GRAVITY_UP : GRAVITY_DOWN) * dt;
    }

    const desired = this.velocity.clone().multiplyScalar(dt);
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();

    this.coyoteTimer = this.grounded ? COYOTE_TIME : Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    // Hitting a ceiling / landing: zero out vertical velocity if the
    // controller clipped our vertical motion.
    if (Math.abs(moved.y - desired.y) > 1e-4 && !this.grounded) {
      this.velocity.y = moved.y / dt;
    }

    const t = this.body.translation();
    this.prevPos.copy(this.currPos);
    this.currPos.set(t.x + moved.x, t.y + moved.y, t.z + moved.z);
    this.body.setNextKinematicTranslation({ x: this.currPos.x, y: this.currPos.y, z: this.currPos.z });

    this.faceLockTimer = Math.max(0, this.faceLockTimer - dt);
    if (this.faceLockTimer <= 0 && horiz.lengthSq() > 0.25) {
      this.targetYaw = Math.atan2(horiz.x, horiz.z);
    }
  }

  // Face a specific direction (e.g. toward the crosshair while firing),
  // overriding movement-based facing for a short window.
  lockFacing(yaw, time = 0.35) {
    this.targetYaw = yaw;
    this.faceLockTimer = time;
  }

  reset(spawn) {
    this.body.setTranslation({ x: spawn.x, y: spawn.y, z: spawn.z }, true);
    this.velocity.set(0, 0, 0);
    this.grounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.faceLockTimer = 0;
    this.prevPos.set(spawn.x, spawn.y, spawn.z);
    this.currPos.copy(this.prevPos);
    this.mesh.position.copy(this.prevPos);
  }

  // Procedural animation: stride, arm swing, jump pose, aim pose, idle bob.
  animate(dt) {
    const { legL, legR, armL, armR, torso, head, visual } = this.parts;
    const damp = THREE.MathUtils.damp;

    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const runWeight = THREE.MathUtils.clamp(speed / MAX_SPEED, 0, 1);
    this.runPhase += dt * (2 + speed * 1.7);
    this.idleTime += dt;

    const swing = Math.sin(this.runPhase) * 0.85 * runWeight;
    const aiming = this.faceLockTimer > 0;

    let legLx = swing;
    let legRx = -swing;
    let armLx = -swing * 0.7;
    let armRx = swing * 0.7;
    let armLz = 0.08;
    let armRz = -0.08;

    if (!this.grounded) {
      // Airborne: legs trail, arms lift outward.
      legLx = 0.5;
      legRx = -0.3;
      armLx = -0.4;
      armRx = -0.4;
      armLz = 0.55;
      armRz = -0.55;
    }
    if (aiming) {
      // Right arm points straight at the crosshair.
      armRx = -Math.PI / 2 + 0.05;
      armRz = -0.05;
    }

    const k = 14;
    legL.rotation.x = damp(legL.rotation.x, legLx, k, dt);
    legR.rotation.x = damp(legR.rotation.x, legRx, k, dt);
    armL.rotation.x = damp(armL.rotation.x, armLx, k, dt);
    armR.rotation.x = damp(armR.rotation.x, armRx, k, dt);
    armL.rotation.z = damp(armL.rotation.z, armLz, k, dt);
    armR.rotation.z = damp(armR.rotation.z, armRz, k, dt);

    // Lean into the run, bob gently at rest.
    visual.rotation.x = damp(visual.rotation.x, 0.14 * runWeight, 8, dt);
    const idle = (1 - runWeight) * (this.grounded ? 1 : 0);
    torso.position.y = this.torsoBaseY + Math.sin(this.idleTime * 2.2) * 0.015 * idle;
    torso.scale.y = 1 + Math.sin(this.idleTime * 2.2) * 0.02 * idle;
    head.position.y = 0.68 + Math.abs(Math.sin(this.runPhase)) * 0.035 * runWeight;
  }

  // Called once per rendered frame; alpha interpolates between physics steps.
  syncMesh(alpha, dt) {
    this.mesh.position.lerpVectors(this.prevPos, this.currPos, alpha);

    let diff = this.targetYaw - this.mesh.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.mesh.rotation.y += diff * Math.min(1, dt * 12);

    this.animate(dt);
  }
}
