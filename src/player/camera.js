import * as THREE from 'three';
import { getTerrainHeight } from '../world/terrain.js';

const MIN_DIST = 4;
const MAX_DIST = 18;
const MIN_PITCH = 0.08;
const MAX_PITCH = 1.25;

export class ThirdPersonCamera {
  constructor(camera, input) {
    this.camera = camera;
    this.input = input;

    this.yaw = Math.PI; // start looking at the player from behind (-z)
    this.pitch = 0.42;
    this.distance = 9;

    this.smoothFocus = new THREE.Vector3();
    this.smoothPos = new THREE.Vector3();
    this.initialized = false;
    this.trauma = 0;
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, targetPos) {
    const drag = this.input.consumeMouseDelta();
    this.yaw -= drag.x * 0.005;
    this.pitch = THREE.MathUtils.clamp(this.pitch + drag.y * 0.004, MIN_PITCH, MAX_PITCH);

    const wheel = this.input.consumeWheel();
    this.distance = THREE.MathUtils.clamp(this.distance * (1 + wheel * 0.001), MIN_DIST, MAX_DIST);

    const focus = new THREE.Vector3(targetPos.x, targetPos.y + 1.7, targetPos.z);
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).multiplyScalar(this.distance);
    const desired = focus.clone().add(offset);

    // Keep the camera out of the ground and the sea.
    const floor = Math.max(getTerrainHeight(desired.x, desired.z) + 0.6, 0.7);
    desired.y = Math.max(desired.y, floor);

    if (!this.initialized) {
      this.smoothFocus.copy(focus);
      this.smoothPos.copy(desired);
      this.initialized = true;
    } else {
      // Exponential smoothing, framerate independent.
      this.smoothPos.lerp(desired, 1 - Math.exp(-dt * 8));
      this.smoothFocus.lerp(focus, 1 - Math.exp(-dt * 14));
    }

    this.camera.position.copy(this.smoothPos);

    if (this.trauma > 0) {
      const t = this.trauma * this.trauma;
      this.camera.position.x += (Math.random() - 0.5) * t * 0.9;
      this.camera.position.y += (Math.random() - 0.5) * t * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * t * 0.9;
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
    }

    this.camera.lookAt(this.smoothFocus);
  }
}
