import * as THREE from 'three';

// Pooled instanced particle shards. Dead particles are collapsed to zero
// scale; the pool recycles oldest-first so bursts can never overflow it.
export class Particles {
  constructor(scene, max = 600) {
    this.max = max;
    const geometry = new THREE.TetrahedronGeometry(0.13);
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.pool = [];
    for (let i = 0; i < max; i++) {
      this.pool.push({
        life: 0,
        maxLife: 1,
        size: 0,
        dead: true,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: new THREE.Vector3(),
      });
    }
    this.cursor = 0;
    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();

    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, zero);
  }

  burst(origin, colorHex, { count = 14, speed = 7, up = 4, size = 1, life = 0.6 } = {}) {
    const base = new THREE.Color(colorHex);
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const p = this.pool[i];
      p.dead = false;
      p.life = p.maxLife = life * (0.7 + Math.random() * 0.6);
      p.size = size * (0.6 + Math.random() * 0.8);
      p.pos.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const r = 0.3 + Math.random() * 0.7;
      p.vel.set(Math.cos(a) * speed * r, up * (0.4 + Math.random()), Math.sin(a) * speed * r);
      p.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      p.spin.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
      this.tmpColor.copy(base).offsetHSL(0, 0, (Math.random() - 0.5) * 0.18);
      this.mesh.setColorAt(i, this.tmpColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.pool[i];
      if (p.dead) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.dead = true;
        this.dummy.position.copy(p.pos);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vel.y -= 22 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(p.size * (p.life / p.maxLife));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
