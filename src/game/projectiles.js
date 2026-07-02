import * as THREE from 'three';
import { getTerrainHeight } from '../world/terrain.js';

const SPEED = 55;
const LIFETIME = 1.4;

export class Projectiles {
  constructor(scene, particles) {
    this.particles = particles;
    this.max = 48;

    const geometry = new THREE.CapsuleGeometry(0.07, 0.42, 3, 8);
    geometry.rotateX(Math.PI / 2); // align bolt along +z so lookAt orients it
    const material = new THREE.MeshBasicMaterial({ color: 0xffd35c, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, this.max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.shots = [];
    for (let i = 0; i < this.max; i++) {
      this.shots.push({ active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 });
    }
    this.dummy = new THREE.Object3D();
    this.tmp = new THREE.Vector3();

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.max; i++) this.mesh.setMatrixAt(i, zero);
  }

  fire(origin, dir) {
    const shot = this.shots.find((s) => !s.active);
    if (!shot) return false;
    shot.active = true;
    shot.pos.copy(origin);
    shot.vel.copy(dir).multiplyScalar(SPEED);
    shot.life = LIFETIME;
    return true;
  }

  // onKill(slime) is called when a shot finishes an enemy off.
  update(dt, enemies, onKill) {
    for (let i = 0; i < this.max; i++) {
      const s = this.shots[i];
      if (!s.active) continue;

      s.life -= dt;
      s.pos.addScaledVector(s.vel, dt);

      let done = s.life <= 0;

      if (!done && s.pos.y < getTerrainHeight(s.pos.x, s.pos.z) + 0.05) {
        this.particles.burst(s.pos, 0xcbb98a, { count: 6, speed: 3, up: 3, size: 0.7, life: 0.4 });
        done = true;
      }

      if (!done && enemies) {
        this.tmp.copy(s.vel).normalize();
        const result = enemies.hitTest(s.pos, 1, this.tmp);
        if (result.hit) {
          this.particles.burst(s.pos, 0xfff2b0, { count: 5, speed: 4, up: 2, size: 0.5, life: 0.3 });
          if (result.killed) onKill(result.slime);
          done = true;
        }
      }

      if (done) {
        s.active = false;
        this.dummy.position.copy(s.pos);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      this.dummy.position.copy(s.pos);
      this.dummy.lookAt(this.tmp.copy(s.pos).add(s.vel));
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.max; i++) {
      this.shots[i].active = false;
      this.mesh.setMatrixAt(i, zero);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
