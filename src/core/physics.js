import RAPIER from '@dimforge/rapier3d-compat';

export const FIXED_DT = 1 / 60;

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = FIXED_DT;
  return {
    RAPIER,
    world,
    step: () => world.step(),
  };
}
