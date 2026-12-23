// ============================================================
// HD-2D · escenario: un único WebGLRenderer compartido por todas
// las pantallas + postproceso propio (profundidad de campo tipo
// diorama, bloom, corrección de color y viñeta).
// ============================================================
import * as THREE from '../vendor/three.module.min.js';

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const LIN_DEPTH = `
uniform sampler2D tDepth; uniform float uNear, uFar, uFocus, uRange, uFall, uTilt;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (uNear * uFar) / (uFar - d * (uFar - uNear)); }
// <0 = primer plano, >0 = fondo
float cocAt(vec2 uv){
  float z = viewZ(uv) - uFocus;
  float c = sign(z) * clamp((abs(z) - uRange) / uFall, 0.0, 1.0);
  float t = clamp((abs(uv.y - 0.44) - 0.30) * uTilt, 0.0, 1.0);
  return abs(c) > t ? c : (z < 0.0 ? -t : t);
}`;

// Desenfoque «bokeh» a media resolución. El alfa guarda cuánto
// primer plano desenfocado invade el píxel (para cubrir bordes).
const DOF = `
varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uPx; uniform float uRadius;
${LIN_DEPTH}
void main(){
  float c0 = cocAt(vUv);
  vec3 acc = min(texture2D(tScene, vUv).rgb, vec3(6.0)); float w = 1.0, fg = 0.0;
  for (int i = 1; i <= TAPS; i++) {
    float r = sqrt(float(i) / float(TAPS)), a = float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uRadius * uPx;
    float c = cocAt(uv);
    float near = c < 0.0 ? step(r * 0.9, -c) : 0.0;
    float k = max(near, c > 0.0 ? smoothstep(r - 0.25, r, min(c, max(c0, 0.0) + 0.02)) : 0.0);
    k = max(k, 0.001);
    acc += min(texture2D(tScene, uv).rgb, vec3(6.0)) * k; w += k; fg += near;
  }
  gl_FragColor = vec4(acc / w, clamp(fg / float(TAPS) * 1.9, 0.0, 1.0));
}`;

const DOWN = `
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThr;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uPx * vec2(-1., -1.)).rgb + texture2D(tSrc, vUv + uPx * vec2(1., -1.)).rgb;
  c += texture2D(tSrc, vUv + uPx * vec2(-1., 1.)).rgb + texture2D(tSrc, vUv + uPx).rgb;
  c /= 8.0;
  if (uThr > 0.0) { c = min(c, vec3(9.0)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThr, uThr * 2.2, l); }
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = `
varying vec2 vUv; uniform sampler2D tSrc, tAdd; uniform vec2 uPx;
void main(){
  vec3 c = vec3(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)
    c += texture2D(tSrc, vUv + uPx * vec2(x, y)).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
  gl_FragColor = vec4(c / 16.0 * 0.85 + texture2D(tAdd, vUv).rgb, 1.0);
}`;

const FINAL = `
varying vec2 vUv; uniform sampler2D tScene, tDof, tBloom;
uniform float uBloom, uExposure, uSat, uContrast, uVig, uTime, uFade, uUseDof; uniform vec3 uShadow, uHigh, uFlash;
${LIN_DEPTH}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uUseDof > 0.5) {
    vec4 b = texture2D(tDof, vUv);
    float k = max(smoothstep(0.02, 0.35, abs(cocAt(vUv))), smoothstep(0.05, 0.6, b.a));
    c = mix(c, b.rgb, k);
  }
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c = aces(c * uExposure);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c *= mix(uShadow, uHigh, smoothstep(0.0, 0.75, l));     // tonos partidos
  c = (c - 0.5) * uContrast + 0.5;
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVig * smoothstep(0.18, 0.85, dot(q, q) * 2.0);
  c += uFlash;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  float n = fract(sin(dot(vUv * 913.7 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4((c + (n - 0.5) * 0.018) * uFade, 1.0);
}`;

let shared = null;

let noGL = false; // si falla una vez no se reintenta en cada visita
export function webglAvailable() {
  if (noGL) return false;
  try { getStage(); return true; } catch (e) { noGL = true; console.warn('HD-2D no disponible:', e); return false; }
}

export function getStage() { return shared ??= createStage(); }

// Calidad: 'alta' | 'media' | 'baja'. Se ajusta sola si faltan FPS.
const QUALITY = {
  alta:  { dpr: 1.75, samples: 4, taps: 30, dof: true,  shadow: 2048 },
  media: { dpr: 1.25, samples: 2, taps: 18, dof: true,  shadow: 1024 },
  baja:  { dpr: 0.85, samples: 0, taps: 10, dof: false, shadow: 512 },
};

function createStage() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // la conversión la hace FINAL
  renderer.info.autoReset = true;

  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  quadScene.add(quad);
  const mat = (frag, uniforms, defines) => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: frag, uniforms, defines: defines ?? {}, depthTest: false, depthWrite: false,
  });
  const u = v => ({ value: v });
  const depthU = { tDepth: u(null), uNear: u(1), uFar: u(100), uFocus: u(12), uRange: u(1.6), uFall: u(6), uTilt: u(1.2) };
  const mDof = mat(DOF, { tScene: u(null), uPx: u(new THREE.Vector2()), uRadius: u(10), ...depthU }, { TAPS: 30 });
  const mDown = mat(DOWN, { tSrc: u(null), uPx: u(new THREE.Vector2()), uThr: u(0) });
  const mUp = mat(UP, { tSrc: u(null), tAdd: u(null), uPx: u(new THREE.Vector2()) });
  const mFinal = mat(FINAL, {
    tScene: u(null), tDof: u(null), tBloom: u(null), uBloom: u(0.5), uExposure: u(1), uSat: u(1.1), uContrast: u(1.06),
    uVig: u(0.75), uTime: u(0), uFade: u(1), uUseDof: u(1), uShadow: u(new THREE.Color(1, 1, 1)), uHigh: u(new THREE.Color(1, 1, 1)),
    uFlash: u(new THREE.Color(0, 0, 0)), ...depthU,
  });

  let rtScene, rtDof, bloomDown = [], bloomUp = [];
  let W = 0, H = 0, quality = pickQuality(), level = QUALITY[quality];
  const rt = (w, h, opts = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...opts,
  });

  function allocate() {
    [rtScene, rtDof, ...bloomDown, ...bloomUp].forEach(r => { r?.depthTexture?.dispose(); r?.dispose(); });
    const depthTexture = new THREE.DepthTexture(W, H); depthTexture.type = THREE.UnsignedIntType;
    rtScene = rt(W, H, { depthBuffer: true, depthTexture, samples: level.samples });
    rtDof = rt(W / 2, H / 2);
    bloomDown = []; bloomUp = [];
    for (let i = 1; i <= 5; i++) { bloomDown.push(rt(W / 2 ** i, H / 2 ** i)); if (i < 5) bloomUp.push(rt(W / 2 ** i, H / 2 ** i)); }
    mDof.defines.TAPS = level.taps; mDof.needsUpdate = true;
  }

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  const stage = {
    canvas, renderer, view: null,
    get quality() { return quality; },
    get shadowSize() { return level.shadow; },
    setQuality(q, persist = true) {
      if (!QUALITY[q]) return;
      quality = q; level = QUALITY[q]; W = 0;
      if (persist) localStorage.setItem('guildbound-gfx', q);
    },
    // view: { scene, camera, update(dt,t), look:{...}, resize?(aspect) }. Se libera al cambiar de vista.
    mount(container, view) {
      stage.view?.dispose?.();
      stage.view = view;
      container.prepend(canvas);
      W = 0; last = performance.now(); slow = 0;
      if (!looping) { looping = true; requestAnimationFrame(loop); }
    },
    unmount(view) {
      if (view && stage.view !== view) return;
      stage.view?.dispose?.(); stage.view = null; canvas.remove();
    },
    render,
  };

  function resize() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, level.dpr) * (level.dpr < 1 ? level.dpr : 1);
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
    if (w !== W || h !== H) {
      W = w; H = h;
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      allocate();
      stage.view.camera.aspect = cw / ch;
      stage.view.resize?.(cw / ch);
      stage.view.camera.updateProjectionMatrix();
    }
    return true;
  }

  function render(t) {
    const { scene, camera, look = {} } = stage.view;
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);

    depthU.tDepth.value = rtScene.depthTexture;
    depthU.uNear.value = camera.near; depthU.uFar.value = camera.far;
    depthU.uFocus.value = look.focus ?? 12; depthU.uRange.value = look.range ?? 1.6;
    depthU.uFall.value = look.falloff ?? 6; depthU.uTilt.value = look.tilt ?? 1.2;
    if (level.dof) {
      mDof.uniforms.tScene.value = rtScene.texture;
      mDof.uniforms.uPx.value.set(1 / W, 1 / H);
      mDof.uniforms.uRadius.value = (look.blur ?? 0.016) * H;
      pass(mDof, rtDof);
    }
    let src = rtScene;
    bloomDown.forEach((r, i) => {
      mDown.uniforms.tSrc.value = src.texture;
      mDown.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
      mDown.uniforms.uThr.value = i === 0 ? (look.bloomThreshold ?? 0.85) : 0;
      pass(mDown, r); src = r;
    });
    for (let i = bloomUp.length - 1; i >= 0; i--) {
      mUp.uniforms.tSrc.value = src.texture; mUp.uniforms.tAdd.value = bloomDown[i].texture;
      mUp.uniforms.uPx.value.set(1 / src.width, 1 / src.height);
      pass(mUp, bloomUp[i]); src = bloomUp[i];
    }
    const f = mFinal.uniforms;
    f.tScene.value = rtScene.texture; f.tDof.value = rtDof.texture; f.tBloom.value = src.texture;
    f.uUseDof.value = level.dof ? 1 : 0; f.uTime.value = t % 10;
    f.uBloom.value = look.bloom ?? 0.5; f.uExposure.value = look.exposure ?? 1; f.uSat.value = look.saturation ?? 1.1;
    f.uContrast.value = look.contrast ?? 1.05; f.uVig.value = look.vignette ?? 0.75; f.uFade.value = look.fade ?? 1;
    f.uShadow.value.set(look.shadowTint ?? 0xffffff); f.uHigh.value.set(look.highTint ?? 0xffffff);
    f.uFlash.value.setRGB(...(look.flash ?? [0, 0, 0]));
    pass(mFinal, null);
  }

  let looping = false, last = 0, time = 0, slow = 0;
  function loop(now) {
    if (!stage.view) { looping = false; return; }
    if (!canvas.isConnected) { stage.unmount(stage.view); looping = false; return; }
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(0.12, Math.max(0, raw)); time += dt;
    if (!resize()) return;
    stage.view.update(dt, time);
    render(time);
    // Menos de ~28 FPS sostenidos → baja un escalón de calidad
    if (document.visibilityState === 'visible' && raw < 0.5) slow = Math.max(0, slow + (raw > 0.036 ? raw : -raw * 2));
    if (slow > 4 && !stage.lockQuality) {
      slow = 0;
      if (quality === 'alta') stage.setQuality('media', false); else if (quality === 'media') stage.setQuality('baja', false);
    }
  }
  return stage;
}

function pickQuality() {
  const saved = localStorage.getItem('guildbound-gfx');
  if (QUALITY[saved]) return saved;
  return matchMedia('(pointer: coarse)').matches ? 'media' : 'alta';
}

// Libera geometrías y materiales propios de una escena
export function disposeScene(scene) {
  scene.traverse(o => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    o.shadow?.map?.dispose?.();
  });
}
