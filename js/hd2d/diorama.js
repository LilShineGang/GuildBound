// ============================================================
// HD-2D · diorama base: cámara, luces, niebla y tramos en bucle.
// Lo comparten la mazmorra y (con decorado fijo) la taberna.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';
import { getStage, disposeScene } from './stage.js';
import { groundMist, motes, flameTime, CHUNK } from './kit.js';

const TORCH_LIGHTS = 4;

export function createDiorama(biome) {
  const stage = getStage();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(biome.fog[0]);
  scene.fog = new THREE.FogExp2(...biome.fog);
  const camera = new THREE.PerspectiveCamera(27, 16 / 9, 1, 60);
  const cam = { base: new THREE.Vector3(0, 3.7, 13), look: new THREE.Vector3(0, 1.75, 0), shake: 0, zoom: 1, panX: 0, k: 1 };

  scene.add(new THREE.HemisphereLight(...biome.hemi));
  const key = new THREE.DirectionalLight(biome.key.color, biome.key.intensity);
  key.position.set(...biome.key.pos); key.target.position.set(0, 0, 0);
  key.castShadow = true; key.shadow.mapSize.setScalar(stage.shadowSize);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 9, bottom: -7, near: 1, far: 26 });
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(biome.rim.color, biome.rim.intensity); rim.position.set(...biome.rim.pos); scene.add(rim);
  const lantern = new THREE.PointLight(biome.lantern.color, biome.lantern.intensity, 9, 1.8); lantern.position.set(-2, 2.4, 3); scene.add(lantern);
  const fxLight = new THREE.PointLight(0xffffff, 0, 9, 1.6); scene.add(fxLight); // destellos de hechizos
  const torchLights = Array.from({ length: TORCH_LIGHTS }, () => {
    const l = new THREE.PointLight(biome.torch.color, 0, biome.torch.distance, 1.7); scene.add(l); return l;
  });

  const world = new THREE.Group(); scene.add(world);
  const chunks = [];
  for (let i = 0; i < biome.chunks; i++) {
    const c = biome.chunk(i); c.x = (i - (biome.chunks - 1) / 2) * CHUNK; world.add(c.group); chunks.push(c);
  }
  const span = biome.chunks * CHUNK;
  const mist = biome.mist && groundMist(34, ...biome.mist); if (mist) scene.add(mist);
  const dust = motes(biome.motes.n, [22, 6.5, 8], biome.motes.color, { size: biome.motes.size ?? 0.035, speed: biome.motes.speed ?? [0.05, 0.1, 0], opacity: biome.motes.opacity ?? 0.9 });
  scene.add(dust);

  const d = {
    scene, camera, cam, world, lantern, fxLight, look: { focus: 14, range: 1.7, falloff: 7.5, blur: 0.014, tilt: 1.3, ...biome.look }, biome,
    // scroll: unidades de mundo avanzadas en este cuadro
    tick(dt, t, scroll = 0) {
      flameTime.value = t;
      for (const c of chunks) { c.x -= scroll; if (c.x < -span / 2) c.x += span; c.group.position.x = c.x; c.tick?.(dt, t); }
      const near = [];
      for (const c of chunks) for (const q of c.torches) { const x = q.pos.x + c.x; near.push([Math.abs(x), x, q]); }
      near.sort((a, b) => a[0] - b[0]);
      torchLights.forEach((l, i) => {
        const n = near[i]; if (!n) { l.intensity = 0; return; }
        const [ax, x, q] = n; l.position.set(x, q.pos.y, q.pos.z);
        const fl = 0.86 + 0.09 * Math.sin(t * 11 + q.seed * 7) + 0.07 * Math.sin(t * 23.7 + q.seed * 3);
        l.intensity = biome.torch.intensity * fl * (1 - THREE.MathUtils.smoothstep(ax, 9, 13));
      });
      mist?.userData.tick(dt, scroll); dust.userData.tick(dt, scroll, stage.canvas.height);
      fxLight.intensity = Math.max(0, fxLight.intensity - dt * 90);
      cam.shake = Math.max(0, cam.shake - dt * 2.4);
      const s = cam.shake * cam.shake * 0.22;
      camera.position.set(cam.base.x + cam.panX + Math.sin(t * 0.31) * 0.12 + (Math.random() - 0.5) * s,
        cam.base.y + Math.sin(t * 0.43) * 0.05 + (Math.random() - 0.5) * s, cam.base.z * cam.k * cam.zoom);
      camera.lookAt(cam.look.x + cam.panX * 0.8, cam.look.y + (cam.k - 1) * 1.3, cam.look.z); // en vertical mira algo más arriba para no enseñar el borde del suelo
      d.look.focus = Math.hypot(camera.position.z, camera.position.y - 1) * 0.985;
    },
    resize(aspect) { cam.k = aspect < 1.74 ? Math.min(2.1, 1.74 / aspect) : 1; }, // en móvil se aleja para que quepa el combate
    dispose() { disposeScene(scene); },
  };
  return d;
}
