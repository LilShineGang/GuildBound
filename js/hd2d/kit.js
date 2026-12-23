// ============================================================
// HD-2D · piezas de construcción: geometría por lotes con densidad
// de texel constante, actores (sprites con volumen que reciben y
// proyectan luz), antorchas, haces de luz, niebla y partículas.
// ============================================================
import * as THREE from '../vendor/three.module.min.js';
import { glowTexture, shaftTexture, mistTexture, pixelTexture, hash } from './textures.js';

export const CHUNK = 12; // ancho de un tramo de mazmorra

// ---------- Lotes: muchas cajas → una malla por material ----------
export class Batch {
  constructor() { this.groups = new Map(); }
  _g(mat) {
    if (!this.groups.has(mat)) this.groups.set(mat, { pos: [], nor: [], uv: [], idx: [] });
    return this.groups.get(mat);
  }
  // Caja centrada en x,z y apoyada en y
  box(mat, x, y, z, w, h, d, { ry = 0, rz = 0, rx = 0, uo = hash(x * 7 | 0, z * 7 | 0, y * 7 | 0), skip = '' } = {}) {
    const g = this._g(mat), [uw, uh] = mat.userData.unit;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    const X = w / 2, Y = h / 2, Z = d / 2;
    const faces = [
      ['f', [0, 0, 1], [[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]], w, h],
      ['b', [0, 0, -1], [[X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]], w, h],
      ['t', [0, 1, 0], [[-X, Y, Z], [X, Y, Z], [X, Y, -Z], [-X, Y, -Z]], w, d],
      ['r', [1, 0, 0], [[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]], d, h],
      ['l', [-1, 0, 0], [[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]], d, h],
    ];
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (const [id, n, pts, fw, fh] of faces) {
      if (skip.includes(id)) continue;
      const b = g.pos.length / 3;
      const nn = v.fromArray(n).applyMatrix3(nm).normalize().toArray();
      pts.forEach((p, i) => {
        g.pos.push(...v.fromArray(p).applyMatrix4(m).toArray()); g.nor.push(...nn);
        g.uv.push((i === 1 || i === 2 ? fw / uw : 0) + uo, (i >= 2 ? fh / uh : 0) + (id === 't' ? uo : 0));
      });
      g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this;
  }
  // Añade cualquier BufferGeometry ya transformada
  geo(mat, geometry, matrix, uvScale = [1, 1]) {
    const g = this._g(mat), b = g.pos.length / 3;
    const q = geometry.clone().applyMatrix4(matrix);
    g.pos.push(...q.attributes.position.array); g.nor.push(...q.attributes.normal.array);
    const uv = q.attributes.uv.array;
    for (let i = 0; i < uv.length; i += 2) g.uv.push(uv[i] * uvScale[0], uv[i + 1] * uvScale[1]);
    const ix = q.index ? q.index.array : [...Array(q.attributes.position.count).keys()];
    for (const i of ix) g.idx.push(i + b);
    return this;
  }
  build({ cast = true, receive = true } = {}) {
    const group = new THREE.Group();
    for (const [mat, g] of this.groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setIndex(g.idx);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = cast && !mat.userData.noCast; mesh.receiveShadow = receive;
      group.add(mesh);
    }
    return group;
  }
}

// ---------- Hojas de sprites ----------
// Suaviza 2× sin difuminar (EPX): da más detalle a los sprites de 16 px
function epx(src, w, h) {
  const s = new Uint32Array(src.buffer), out = new Uint32Array(w * h * 4);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : s[y * w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
    const o = (y * 2) * w * 2 + x * 2;
    out[o] = c === a && c !== d && a !== b ? a : p;
    out[o + 1] = a === b && a !== c && b !== d ? b : p;
    out[o + w * 2] = d === c && d !== b && c !== a ? c : p;
    out[o + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
  }
  return new Uint8ClampedArray(out.buffer);
}

// Normales «infladas»: la silueta se trata como un volumen redondeado
// para que antorchas y contraluz modelen el sprite.
function inflateNormals(data, w, h, fw, fh) {
  const out = new Uint8ClampedArray(w * h * 4), hgt = new Float32Array(w * h);
  const R = Math.max(3, Math.round(Math.min(fw, fh) * 0.16));
  const solid = (x, y, fx, fy) => x >= fx && y >= fy && x < fx + fw && y < fy + fh && data[(y * w + x) * 4 + 3] > 100;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = Math.floor(x / fw) * fw, fy = Math.floor(y / fh) * fh;
    if (!solid(x, y, fx, fy)) continue;
    let d = R;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const q = Math.hypot(i, j); if (q < d && !solid(x + i, y + j, fx, fy)) d = q;
    }
    const o = (y * w + x) * 4, lum = (data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11) / 255;
    const k = d / R; hgt[y * w + x] = Math.sqrt(1 - (1 - k) * (1 - k)) * R * 0.9 + lum * 0.9;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (a, b) => (a < 0 || b < 0 || a >= w || b >= h) ? 0 : hgt[b * w + a];
    const dx = (at(x - 1, y) - at(x + 1, y)) * 0.55, dy = (at(x, y + 1) - at(x, y - 1)) * 0.55, l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
    out[o] = (dx / l * 0.5 + 0.5) * 255; out[o + 1] = (dy / l * 0.5 + 0.5) * 255; out[o + 2] = (1 / l * 0.5 + 0.5) * 255; out[o + 3] = 255;
  }
  return out;
}

function toCanvas(data, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0); return c;
}

const sheetCache = new Map();
// source: imagen/canvas con cuadros fw×fh. Devuelve {map, normal, cols, rows, fw, fh}
export function spriteSheet(key, source, fw, fh, { smooth = false, filter = null } = {}) {
  if (sheetCache.has(key)) return sheetCache.get(key);
  let w = source.naturalWidth || source.width, h = source.naturalHeight || source.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (filter && filter !== 'none') g.filter = filter;
  g.drawImage(source, 0, 0);
  let data = g.getImageData(0, 0, w, h).data;
  if (smooth) { data = epx(data, w, h); w *= 2; h *= 2; fw *= 2; fh *= 2; }
  const canvas = toCanvas(data, w, h);
  const map = pixelTexture(canvas); map.generateMipmaps = false; map.minFilter = THREE.NearestFilter;
  const normal = pixelTexture(toCanvas(inflateNormals(data, w, h, fw, fh), w, h), false);
  normal.generateMipmaps = false; normal.minFilter = THREE.NearestFilter;
  const sheet = { canvas, map, normal, fw, fh, cols: Math.floor(w / fw), rows: Math.floor(h / fh) };
  sheetCache.set(key, sheet);
  return sheet;
}

// ---------- Actor: sprite vertical con luz, sombra y destello ----------
export class Actor extends THREE.Group {
  constructor(sheet, height, { selfLight = 0.1, aura = null } = {}) {
    super();
    this.sheet = sheet; this.h = height; this.w = height * sheet.fw / sheet.fh;
    const geo = new THREE.PlaneGeometry(this.w, this.h); geo.translate(0, this.h / 2, 0);
    this.mat = new THREE.MeshStandardMaterial({
      map: sheet.map, normalMap: sheet.normal, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85,
      emissiveMap: sheet.map, emissive: 0xffffff, emissiveIntensity: selfLight, transparent: false,
    });
    // Destello blanco (golpe) y disolución (muerte) sin cambiar de shader
    this.fx = { uFlash: { value: 0 }, uDissolve: { value: 0 }, uEdge: { value: new THREE.Color(0xffb060) }, uFlashCol: { value: new THREE.Color(1, 1, 1) } };
    this.mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.fx);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uFlash, uDissolve; uniform vec3 uEdge, uFlashCol;
          float pxHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
        .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
          float dz = pxHash(floor(vMapUv * vec2(textureSize(map, 0)))); if (dz < uDissolve) discard;`)
        .replace('#include <opaque_fragment>', `
          outgoingLight = mix(outgoingLight, uFlashCol * 2.2, uFlash);
          outgoingLight += uEdge * 3.0 * step(dz, uDissolve + 0.12) * step(0.001, uDissolve);
          #include <opaque_fragment>`);
    };
    this.mat.customProgramCacheKey = () => 'actor';
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.castShadow = true; this.mesh.receiveShadow = false;
    this.add(this.mesh);
    // Sombra de contacto: ancla el sprite al suelo aunque no haya foco
    this.blob = new THREE.Mesh(blobGeo(), blobMat());
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.02; this.blob.scale.set(this.w * 0.85, this.w * 0.4, 1);
    this.add(this.blob);
    if (aura) {
      this.aura = glowSprite(aura, this.w * 1.9, 0.35); this.aura.position.set(0, this.h * 0.45, -0.12); this.add(this.aura);
    }
    this.setFrame(0, 0);
  }
  setFrame(col, row = 0, flip = false) {
    const { cols, rows } = this.sheet, uv = this.mesh.geometry.attributes.uv;
    col = ((col % cols) + cols) % cols; row = ((row % rows) + rows) % rows;
    const key = col + row * 100 + (flip ? 1e4 : 0); if (key === this._k) return; this._k = key;
    let u0 = col / cols, u1 = (col + 1) / cols; if (flip) [u0, u1] = [u1, u0];
    const v1 = 1 - row / rows, v0 = 1 - (row + 1) / rows;
    uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

let _bg, _bm;
function blobGeo() { return _bg ??= Object.assign(new THREE.PlaneGeometry(1, 1), { userData: { shared: true } }); }
function blobMat() { return _bm ??= new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }

export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
}

// Cartel plano con textura (vegetación, objetos, estandartes…)
export function billboard(texture, w, h, { emissive = 0.04, cast = true } = {}) {
  const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: emissive }));
  m.castShadow = cast; m.receiveShadow = true; return m;
}

// ---------- Llama pixelada animada ----------
let flameMatShared;
export const flameTime = { value: 0 };
export function flame(size = 0.5, color = [1.0, 0.5, 0.14]) {
  flameMatShared ??= {};
  const key = color.join();
  const mat = flameMatShared[key] ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { t: flameTime, col: { value: new THREE.Color(...color) } },
    vertexShader: 'varying vec2 vUv; varying float s; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(0.,0.,0.,1.); s=fract(sin(w.x*12.7+w.z*3.1)*437.5)*9.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; varying float s; uniform float t; uniform vec3 col;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);} 
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 g=vec2(14.,20.); vec2 u=(floor(vUv*g)+.5)/g; float T=floor(t*14.)/14.+s;
        float k=n(vec2(u.x*4.+s,u.y*4.-T*3.4))*.6+n(vec2(u.x*8.,u.y*7.-T*5.))*.4;
        float x=abs(u.x-.5+(k-.5)*.34*u.y)*2.; float w=(1.-u.y)*(.35+.65*smoothstep(0.,.22,u.y))*1.05;
        float f=w-x+(k-.5)*.55*u.y; if(f<.02) discard;
        vec3 c=f>.5?vec3(1.,.93,.66)*3.4:f>.24?mix(col,vec3(1.,.8,.35),.55)*2.8:col*1.9; gl_FragColor=vec4(c,1.); }`,
  });
  const geo = new THREE.PlaneGeometry(size, size * 1.5); geo.translate(0, size * 0.75, 0);
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat));
  const glow = glowSprite(new THREE.Color(...color), size * 5.5, 0.32); glow.position.y = size * 0.5; g.add(glow);
  g.userData.glow = glow;
  return g;
}

// ---------- Haces de luz ----------
export function lightShaft(w, h, color, opacity = 0.2, tilt = -0.35) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: shaftTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.rotation.z = tilt; m.renderOrder = 3; m.userData.base = opacity; return m;
}

// ---------- Niebla baja en capas ----------
export function groundMist(width, color, opacity, zs = [-2.4, 0.9, 3.2], height = 1.7) {
  const g = new THREE.Group();
  zs.forEach((z, i) => {
    const tex = mistTexture().clone(); tex.repeat.set(width / 9, 1); tex.offset.x = i * 0.37; tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: opacity * (1 - i * 0.18), depthWrite: false, fog: false }));
    m.position.set(0, height * 0.34, z); m.renderOrder = 2; m.userData.v = 0.012 + i * 0.009; g.add(m);
  });
  g.userData.tick = (dt, scroll = 0) => g.children.forEach(m => { m.material.map.offset.x += dt * m.userData.v + scroll / 9; });
  return g;
}

// ---------- Partículas en bucle dentro de una caja ----------
export function motes(n, box, color, { size = 0.05, speed = [0.05, 0.08, 0], opacity = 0.8, twinkle = 1 } = {}) {
  const p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([(Math.random() - 0.5) * box[0], Math.random() * box[1], (Math.random() - 0.5) * box[2]], i * 3); s[i] = Math.random(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, sc: { value: 0 }, col: { value: new THREE.Color(color) }, box: { value: new THREE.Vector3(...box) }, sp: { value: new THREE.Vector3(...speed) }, sz: { value: size }, op: { value: opacity }, tw: { value: twinkle }, px: { value: 600 } },
    vertexShader: `attribute float seed; uniform float t,sc,sz,px,tw; uniform vec3 box,sp; varying float a;
      void main(){ vec3 p=position+sp*t*(.4+seed); p.x-=sc; p.x+=sin(t*.6+seed*40.)*.25; p.y+=sin(t*.8+seed*20.)*.15; p.z+=cos(t*.5+seed*30.)*.2;
        p.x=mod(p.x+box.x*.5,box.x)-box.x*.5; p.y=mod(p.y,box.y); a=mix(1.,.5+.5*sin(t*2.2+seed*60.),tw)*smoothstep(0.,.4,p.y)*smoothstep(box.y,box.y*.7,p.y);
        vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=max(1.5,sz*(.5+seed)*px/-m.z); }`,
    fragmentShader: 'uniform vec3 col; uniform float op; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(col*a*op*smoothstep(1.,.2,d),1.); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 4;
  pts.userData.tick = (dt, scroll = 0, h = 600) => { mat.uniforms.t.value += dt; mat.uniforms.sc.value += scroll; mat.uniforms.px.value = h * 1.8; };
  return pts;
}
