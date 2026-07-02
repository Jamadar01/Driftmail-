import * as THREE from 'three';

export const WATER_LEVEL = 0;

export class Water {
  constructor(scene) {
    const size = 1600;
    const segments = 96;
    this.geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    this.geometry.rotateX(-Math.PI / 2);

    // Keep the undisturbed vertex positions around; waves are re-derived
    // from these every frame so error never accumulates.
    this.basePositions = this.geometry.attributes.position.array.slice();

    const material = new THREE.MeshStandardMaterial({
      color: 0x3d9ea0,
      transparent: true,
      opacity: 0.86,
      flatShading: true,
      roughness: 0.35,
      metalness: 0.05,
    });

    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.position.y = WATER_LEVEL;
    this.mesh.receiveShadow = false;
    scene.add(this.mesh);
  }

  update(time) {
    const pos = this.geometry.attributes.position;
    const base = this.basePositions;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      const y =
        0.18 * Math.sin(x * 0.06 + time * 1.1) +
        0.15 * Math.sin(z * 0.052 - time * 0.9) +
        0.12 * Math.sin((x + z) * 0.033 + time * 0.6);
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    // No normal recompute needed: flat shading derives normals in-shader.
  }
}
