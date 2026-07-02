import * as THREE from 'three';
import { createNoise, fbm2D } from '../utils/noise.js';

export const TERRAIN_SIZE = 400;
export const SEGMENTS = 128;
const MAX_HEIGHT = 30;
const EDGE_DEPTH = 10;

const heightNoise = createNoise(20260702);
const colorNoise = createNoise(987);

// Single source of truth for the island's shape. Both the render mesh and
// the physics collider sample this, so they can never drift apart.
export function getTerrainHeight(x, z) {
  const d = Math.hypot(x, z) / (TERRAIN_SIZE * 0.5); // 0 at center, 1 at edge
  const falloff = Math.max(0, 1 - Math.pow(d, 2.4));
  let n = fbm2D(heightNoise, x, z, { frequency: 1 / 110, octaves: 5 });
  n = (n + 1) / 2;
  n = Math.pow(n, 1.25); // widen valleys, keep peaks
  return (0.15 + 0.85 * n) * MAX_HEIGHT * falloff - (1 - falloff) * EDGE_DEPTH;
}

const SAND = new THREE.Color(0xe3cf95);
const WET_SAND = new THREE.Color(0xb9a06b);
const GRASS_A = new THREE.Color(0x79a84e);
const GRASS_B = new THREE.Color(0x568f42);
const ROCK = new THREE.Color(0x8a8072);

function smoothstep(a, b, t) {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export function createTerrain(scene, world, RAPIER) {
  const geometry = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);

  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, getTerrainHeight(pos.getX(i), pos.getZ(i)));
  }
  geometry.computeVertexNormals();

  // Vertex colors: sand near the waterline, grass inland, rock on steep
  // slopes and peaks, with low-frequency variation so fields aren't uniform.
  const colors = new Float32Array(pos.count * 3);
  const normal = geometry.attributes.normal;
  const c = new THREE.Color();
  const grass = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = pos.getY(i);
    const steep = 1 - normal.getY(i);

    const variation = (fbm2D(colorNoise, x, z, { frequency: 1 / 45, octaves: 2 }) + 1) / 2;
    grass.copy(GRASS_A).lerp(GRASS_B, variation);

    c.copy(WET_SAND).lerp(SAND, smoothstep(-2.5, 0.4, h));
    c.lerp(grass, smoothstep(0.8, 2.6, h));
    c.lerp(ROCK, Math.max(smoothstep(0.28, 0.5, steep), smoothstep(19, 26, h)));

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 1,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);

  // Rapier heightfield ordering (verified empirically): column-major with
  // heights[ix * (n + 1) + iz], both axes spanning [-size/2, +size/2].
  const n = SEGMENTS;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let ix = 0; ix <= n; ix++) {
    for (let iz = 0; iz <= n; iz++) {
      const x = -TERRAIN_SIZE / 2 + (ix * TERRAIN_SIZE) / n;
      const z = -TERRAIN_SIZE / 2 + (iz * TERRAIN_SIZE) / n;
      heights[ix * (n + 1) + iz] = getTerrainHeight(x, z);
    }
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(n, n, heights, { x: TERRAIN_SIZE, y: 1, z: TERRAIN_SIZE }),
    body
  );

  return { mesh, body };
}
