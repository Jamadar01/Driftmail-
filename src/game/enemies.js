import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTerrainHeight } from '../world/terrain.js';

const SLIME_COLORS = [0x77c832, 0x9a3fd1, 0xd13f3f, 0x3fb5a0, 0x8a8f3a];

function placed(geometry, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geometry.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  g.applyMatrix4(m);
  return g;
}

// Each slime is only 4 draw calls: same-material features are merged into
// single geometries, shared across every slime.
const sphereGeo = new THREE.SphereGeometry(0.6, 10, 8);
const spikeGeo = new THREE.ConeGeometry(0.13, 0.36, 5);

// Body + a crest of spikes down the back (tinted per-slime).
const bodyGeo = mergeGeometries([
  sphereGeo.clone(),
  placed(spikeGeo, 0, 0.62, -0.05, -0.15),
  placed(spikeGeo, 0, 0.5, -0.35, -0.7),
  placed(spikeGeo, 0.28, 0.5, -0.22, -0.5, 0, -0.45),
  placed(spikeGeo, -0.28, 0.5, -0.22, -0.5, 0, 0.45),
  placed(spikeGeo, 0, 0.28, -0.54, -1.25),
]);

// Angry brows + gaping mouth (shared dark material).
const browGeo = new THREE.BoxGeometry(0.22, 0.06, 0.07);
const darkGeo = mergeGeometries([
  placed(browGeo, -0.2, 0.34, 0.5, -0.15, 0, -0.4),
  placed(browGeo, 0.2, 0.34, 0.5, -0.15, 0, 0.4),
  placed(new THREE.SphereGeometry(0.22, 8, 6), 0, -0.1, 0.5, 0, 0, 0, 1.35, 0.55, 0.5),
]);

// Glowing eyes (shared unlit ember material).
const glowGeo = mergeGeometries([
  placed(new THREE.SphereGeometry(0.095, 6, 6), -0.21, 0.21, 0.51),
  placed(new THREE.SphereGeometry(0.095, 6, 6), 0.21, 0.21, 0.51),
]);
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff4422, toneMapped: false });

// A few crooked fangs hanging from the upper lip.
const fangGeo = new THREE.ConeGeometry(0.05, 0.12, 4);
const teethGeo = mergeGeometries([
  placed(fangGeo, -0.13, 0.0, 0.6, Math.PI, 0, 0.15),
  placed(fangGeo, 0.0, 0.02, 0.64, Math.PI),
  placed(fangGeo, 0.13, 0.0, 0.6, Math.PI, 0, -0.15),
]);
const teethMat = new THREE.MeshStandardMaterial({ color: 0xfff3da, roughness: 0.4 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1220, roughness: 0.7 });

class Slime {
  constructor(scene, x, z, { hp, speed, scale, color }) {
    this.hp = hp;
    this.maxHp = hp;
    this.speed = speed;
    this.scale = scale;
    this.color = color;
    this.radius = 0.6 * scale;

    this.pos = new THREE.Vector3(x, getTerrainHeight(x, z), z);
    this.heading = new THREE.Vector3(0, 0, 1);
    this.knockback = new THREE.Vector3();
    this.phase = Math.random() * 10;
    this.wobbleSeed = Math.random() * 100;
    this.flashTimer = 0;
    this.spawnTimer = 0.35; // grow-in

    this.material = new THREE.MeshStandardMaterial({
      color, roughness: 0.55, flatShading: true,
    });

    this.group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, this.material);
    body.castShadow = true;
    this.group.add(
      body,
      new THREE.Mesh(darkGeo, darkMat),
      new THREE.Mesh(glowGeo, glowMat),
      new THREE.Mesh(teethGeo, teethMat)
    );
    this.group.position.copy(this.pos);
    scene.add(this.group);
    this.scene = scene;
  }

  update(dt, playerPos, time) {
    this.spawnTimer = Math.max(0, this.spawnTimer - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.material.emissive.setScalar(this.flashTimer > 0 ? 0.9 : 0);

    // Steer toward the player with a personal wobble so packs spread out.
    const toPlayer = new THREE.Vector3(playerPos.x - this.pos.x, 0, playerPos.z - this.pos.z);
    if (toPlayer.lengthSq() > 0.01) {
      toPlayer.normalize();
      const wobble = Math.sin(time * 1.7 + this.wobbleSeed) * 0.45;
      const cos = Math.cos(wobble);
      const sin = Math.sin(wobble);
      toPlayer.set(toPlayer.x * cos - toPlayer.z * sin, 0, toPlayer.x * sin + toPlayer.z * cos);
      this.heading.lerp(toPlayer, Math.min(1, dt * 4)).normalize();
    }

    // Hop cycle: move fastest mid-hop, stick briefly on landing.
    this.phase += dt * (4 + this.speed * 0.5);
    const hop = Math.max(0, Math.sin(this.phase));

    const step = this.speed * (0.25 + hop) * dt;
    const nx = this.pos.x + this.heading.x * step + this.knockback.x * dt;
    const nz = this.pos.z + this.heading.z * step + this.knockback.z * dt;
    const h = getTerrainHeight(nx, nz);
    if (h > -0.5) {
      this.pos.x = nx;
      this.pos.z = nz;
      this.pos.y = h;
    }
    this.knockback.multiplyScalar(Math.exp(-6 * dt));

    // Squash & stretch driven by the hop, plus grow-in on spawn.
    const grow = 1 - this.spawnTimer / 0.35;
    const sy = (0.8 + 0.45 * hop) * this.scale * grow;
    const sxz = (1.1 - 0.25 * hop) * this.scale * grow;
    this.group.scale.set(sxz, sy, sxz);
    this.group.position.set(this.pos.x, this.pos.y + 0.6 * sy + hop * 0.9 * this.scale, this.pos.z);
    this.group.rotation.y = Math.atan2(this.heading.x, this.heading.z);
  }

  hit(dmg, pushDir) {
    this.hp -= dmg;
    this.flashTimer = 0.12;
    this.knockback.addScaledVector(pushDir, 7).y = 0;
    return this.hp <= 0;
  }

  dispose() {
    this.scene.remove(this.group);
    this.material.dispose();
  }
}

export class EnemyManager {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;
    this.slimes = [];
    this.pending = []; // { delay, x, z, stats }
    this.tmp = new THREE.Vector3();
  }

  get aliveCount() {
    return this.slimes.length;
  }

  get pendingCount() {
    return this.pending.length;
  }

  // Difficulty ramp: every wave adds more slimes that spawn faster; HP
  // steps up every 2 waves, speed climbs toward (just under) the player's.
  spawnWave(wave, playerPos) {
    const count = Math.min(34, 4 + wave * 2);
    const hp = 1 + Math.floor((wave - 1) / 2);
    const baseSpeed = Math.min(7.5, 3.2 + wave * 0.35);
    const spawnGap = Math.max(0.12, 0.4 - wave * 0.03);
    const bigChance = Math.min(0.4, 0.12 + wave * 0.02);

    for (let n = 0; n < count; n++) {
      // Ring around the player, land only; give up after a few tries and
      // fall back to a spot near the island center.
      let x = 0;
      let z = 0;
      let found = false;
      for (let tries = 0; tries < 20; tries++) {
        const a = Math.random() * Math.PI * 2;
        const r = 22 + Math.random() * 22;
        x = playerPos.x + Math.cos(a) * r;
        z = playerPos.z + Math.sin(a) * r;
        if (getTerrainHeight(x, z) > 0.5 && Math.hypot(x, z) < 190) {
          found = true;
          break;
        }
      }
      if (!found) {
        const a = Math.random() * Math.PI * 2;
        x = Math.cos(a) * 40;
        z = Math.sin(a) * 40;
      }

      const big = Math.random() < bigChance;
      this.pending.push({
        delay: 0.4 + n * spawnGap,
        x,
        z,
        stats: {
          hp: big ? hp + 2 : hp,
          speed: (big ? baseSpeed * 0.75 : baseSpeed) * (0.85 + Math.random() * 0.3),
          scale: (big ? 1.7 : 1) * (0.85 + Math.random() * 0.3),
          color: SLIME_COLORS[Math.floor(Math.random() * SLIME_COLORS.length)],
        },
      });
    }
  }

  update(dt, playerPos, time, onTouchPlayer) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        this.pending.splice(i, 1);
        const slime = new Slime(this.scene, p.x, p.z, p.stats);
        this.slimes.push(slime);
        this.tmp.set(p.x, getTerrainHeight(p.x, p.z) + 0.6, p.z);
        this.particles.burst(this.tmp, p.stats.color, { count: 10, speed: 4, up: 4, size: 0.8, life: 0.5 });
      }
    }

    for (const slime of this.slimes) {
      slime.update(dt, playerPos, time);

      const dx = playerPos.x - slime.pos.x;
      const dz = playerPos.z - slime.pos.z;
      const dy = playerPos.y - slime.group.position.y;
      if (Math.hypot(dx, dz) < slime.radius + 0.55 && Math.abs(dy) < 1.8) {
        onTouchPlayer(slime);
      }
    }

    // Cheap pairwise separation so slimes don't stack into one blob.
    for (let i = 0; i < this.slimes.length; i++) {
      for (let j = i + 1; j < this.slimes.length; j++) {
        const a = this.slimes[i];
        const b = this.slimes[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dist = Math.hypot(dx, dz);
        const minDist = a.radius + b.radius;
        if (dist > 0.001 && dist < minDist) {
          const push = ((minDist - dist) / dist) * 0.5;
          a.pos.x -= dx * push;
          a.pos.z -= dz * push;
          b.pos.x += dx * push;
          b.pos.z += dz * push;
        }
      }
    }
  }

  hitTest(point, dmg, pushDir) {
    for (let i = 0; i < this.slimes.length; i++) {
      const slime = this.slimes[i];
      if (point.distanceTo(slime.group.position) < slime.radius + 0.35) {
        const killed = slime.hit(dmg, pushDir);
        if (killed) {
          this.particles.burst(slime.group.position, slime.color, {
            count: 16 + Math.round(slime.scale * 6),
            speed: 7,
            up: 5,
            size: slime.scale,
            life: 0.7,
          });
          slime.dispose();
          this.slimes.splice(i, 1);
        }
        return { hit: true, killed, slime };
      }
    }
    return { hit: false };
  }

  clear() {
    for (const slime of this.slimes) slime.dispose();
    this.slimes.length = 0;
    this.pending.length = 0;
  }
}
