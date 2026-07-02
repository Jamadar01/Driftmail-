import * as THREE from 'three';
import { getTerrainHeight } from '../world/terrain.js';
import { sfx } from './sfx.js';

const MAX_HP = 5;
const FIRE_COOLDOWN = 0.16;
const INTERMISSION = 3;
const HURT_INVULN = 1.0;

export class Game {
  constructor({ camera, thirdPersonCamera, player, input, hud, projectiles, enemies }) {
    this.camera = camera;
    this.thirdPersonCamera = thirdPersonCamera;
    this.player = player;
    this.input = input;
    this.hud = hud;
    this.projectiles = projectiles;
    this.enemies = enemies;

    this.state = 'intermission';
    this.timer = 1.5; // short grace period before wave 1
    this.wave = 0;
    this.score = 0;
    this.hp = MAX_HP;
    this.invuln = 0;
    this.fireCooldown = 0;

    this.tmpDir = new THREE.Vector3();
    this.tmpMuzzle = new THREE.Vector3();

    hud.setScore(0);
    hud.setHearts(this.hp, MAX_HP);
    input.onLockChange((locked) => hud.setAiming(locked));
  }

  update(dt, time) {
    if (this.state === 'gameover') return;

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    if (this.input.locked && this.input.mouseDown(0) && this.fireCooldown <= 0) {
      this.shoot();
    }

    if (this.state === 'intermission') {
      this.timer -= dt;
      if (this.timer <= 0) this.startWave();
    } else if (this.enemies.aliveCount === 0 && this.enemies.pendingCount === 0) {
      const bonus = 25 * this.wave;
      this.score += bonus;
      this.hud.setScore(this.score);
      this.hud.banner(`wave clear! +${bonus}`);
      this.state = 'intermission';
      this.timer = INTERMISSION;
    }

    const playerPos = this.player.mesh.position;
    this.enemies.update(dt, playerPos, time, (slime) => this.touchedBy(slime));
    this.projectiles.update(dt, this.enemies, (slime) => this.killed(slime));
  }

  shoot() {
    this.fireCooldown = FIRE_COOLDOWN;

    // Shots travel toward whatever the crosshair is on: aim from the
    // muzzle at a far point along the camera's center ray.
    const camDir = this.camera.getWorldDirection(this.tmpDir);
    this.tmpMuzzle.copy(this.player.mesh.position);
    this.tmpMuzzle.y += 0.4; // shoulder height of the aimed arm
    this.tmpMuzzle.addScaledVector(camDir, 0.75);

    const target = camDir.multiplyScalar(70).add(this.camera.position);
    const dir = target.sub(this.tmpMuzzle).normalize();

    this.projectiles.fire(this.tmpMuzzle, dir);
    this.player.lockFacing(Math.atan2(dir.x, dir.z));
    this.thirdPersonCamera.shake(0.06);
    sfx.pew();
  }

  killed(slime) {
    this.score += 10 * slime.maxHp;
    this.hud.setScore(this.score);
    this.thirdPersonCamera.shake(0.1);
    sfx.pop();
  }

  touchedBy() {
    if (this.invuln > 0) return;
    this.invuln = HURT_INVULN;
    this.hp -= 1;
    this.hud.setHearts(this.hp, MAX_HP);
    this.hud.flashVignette();
    this.thirdPersonCamera.shake(0.5);
    sfx.hurt();
    if (this.hp <= 0) this.gameOver();
  }

  startWave() {
    this.wave += 1;
    this.state = 'wave';
    this.hud.setWave(this.wave);
    this.hud.banner(`WAVE ${this.wave}`);
    sfx.wave();
    this.enemies.spawnWave(this.wave, this.player.mesh.position);
  }

  gameOver() {
    this.state = 'gameover';
    sfx.gameOver();
    document.exitPointerLock?.();
    this.hud.showGameOver(this.score, () => this.restart());
  }

  restart() {
    this.hud.hideGameOver();
    this.enemies.clear();
    this.projectiles.clear();
    this.score = 0;
    this.hp = MAX_HP;
    this.wave = 0;
    this.invuln = 0;
    this.hud.setScore(0);
    this.hud.setHearts(this.hp, MAX_HP);
    this.hud.setWave(0);
    this.player.reset({ x: 0, y: getTerrainHeight(0, 0) + 2, z: 0 });
    this.state = 'intermission';
    this.timer = 1.5;
  }
}
