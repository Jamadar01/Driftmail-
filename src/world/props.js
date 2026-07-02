import * as THREE from 'three';
import { getTerrainHeight } from './terrain.js';
import { mulberry32 } from '../utils/noise.js';

const SCATTER_RADIUS = 185;
const TREE_COUNT = 320;
const ROCK_COUNT = 90;

function slopeAt(x, z) {
  const e = 1;
  const dx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const dz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

// Rejection-sample scatter points: minHeight keeps props out of the water,
// maxSlope keeps trees off cliffsides.
function scatterPoints(rand, count, minHeight, maxSlope) {
  const points = [];
  let attempts = 0;
  while (points.length < count && attempts < count * 12) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * SCATTER_RADIUS;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const h = getTerrainHeight(x, z);
    if (h < minHeight || slopeAt(x, z) > maxSlope) continue;
    points.push({ x, z, h });
  }
  return points;
}

export function scatterProps(scene) {
  const rand = mulberry32(4242);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // --- Trees: instanced cone foliage + cylinder trunk (placeholders) ---
  const treePoints = scatterPoints(rand, TREE_COUNT, 2.2, 0.55);

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.6, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePoints.length);

  const foliageGeo = new THREE.ConeGeometry(1.6, 3.6, 6);
  const foliageMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, treePoints.length);

  treePoints.forEach((p, i) => {
    const s = 0.8 + rand() * 0.8;
    const yaw = rand() * Math.PI * 2;

    dummy.position.set(p.x, p.h + 0.8 * s, p.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.h + (1.6 + 1.8) * s, p.z);
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);

    color.setHSL(0.28 + rand() * 0.06, 0.45 + rand() * 0.15, 0.32 + rand() * 0.1);
    foliage.setColorAt(i, color);
  });

  trunks.castShadow = true;
  trunks.receiveShadow = true;
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  scene.add(trunks, foliage);

  // --- Rocks: instanced low-poly spheres (placeholders) ---
  const rockPoints = scatterPoints(rand, ROCK_COUNT, 0.8, 1.2);

  const rockGeo = new THREE.IcosahedronGeometry(0.7, 0);
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockPoints.length);

  rockPoints.forEach((p, i) => {
    const s = 0.5 + rand() * 1.4;
    dummy.position.set(p.x, p.h + 0.25 * s, p.z);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(s, s * (0.7 + rand() * 0.5), s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);

    const g = 0.5 + rand() * 0.12;
    color.setRGB(g * 1.05, g, g * 0.92);
    rocks.setColorAt(i, color);
  });

  rocks.castShadow = true;
  rocks.receiveShadow = true;
  scene.add(rocks);

  return { trunks, foliage, rocks };
}
