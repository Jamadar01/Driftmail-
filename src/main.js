import { Engine } from './core/engine.js';
import { createPhysics, FIXED_DT } from './core/physics.js';
import { Input } from './core/input.js';
import { createTerrain, getTerrainHeight } from './world/terrain.js';
import { Water } from './world/water.js';
import { scatterProps } from './world/props.js';
import { PlayerController } from './player/controller.js';
import { ThirdPersonCamera } from './player/camera.js';
import { Particles } from './game/particles.js';
import { Projectiles } from './game/projectiles.js';
import { EnemyManager } from './game/enemies.js';
import { Hud } from './game/hud.js';
import { Game } from './game/game.js';

async function start() {
  const engine = new Engine(document.getElementById('app'));
  const input = new Input(engine.renderer.domElement);
  const physics = await createPhysics();

  createTerrain(engine.scene, physics.world, physics.RAPIER);
  const water = new Water(engine.scene);
  scatterProps(engine.scene);

  const spawn = { x: 0, y: getTerrainHeight(0, 0) + 2, z: 0 };
  const player = new PlayerController(physics.world, physics.RAPIER, engine.scene, spawn);
  const thirdPersonCamera = new ThirdPersonCamera(engine.camera, input);

  const particles = new Particles(engine.scene);
  const projectiles = new Projectiles(engine.scene, particles);
  const enemies = new EnemyManager(engine.scene, particles);
  const hud = new Hud();
  const game = new Game({
    camera: engine.camera,
    thirdPersonCamera,
    player,
    input,
    hud,
    projectiles,
    enemies,
  });

  // FPS counter, toggled with F.
  const fpsEl = document.getElementById('fps');
  let fpsVisible = false;
  input.onKeyPress('KeyF', () => {
    fpsVisible = !fpsVisible;
    fpsEl.style.display = fpsVisible ? 'block' : 'none';
  });
  let fpsFrames = 0;
  let fpsTimer = 0;

  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const time = now / 1000;

    // Physics runs at a fixed 60 Hz regardless of display refresh rate.
    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      player.fixedUpdate(FIXED_DT, input, engine.camera);
      physics.step();
      accumulator -= FIXED_DT;
    }

    const alpha = accumulator / FIXED_DT;
    player.syncMesh(alpha, dt);
    thirdPersonCamera.update(dt, player.mesh.position);

    game.update(dt, time);
    particles.update(dt);

    engine.updateSun(player.mesh.position);
    water.update(time);

    if (fpsVisible) {
      fpsFrames++;
      fpsTimer += dt;
      if (fpsTimer >= 0.25) {
        fpsEl.textContent = `${Math.round(fpsFrames / fpsTimer)} fps`;
        fpsFrames = 0;
        fpsTimer = 0;
      }
    }

    input.endFrame();
    engine.render();
  }
  requestAnimationFrame(frame);
}

start();
