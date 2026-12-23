// ============================================================
// Cargador de imágenes. Todo el arte se genera por código en
// js/hd2d/ (créditos de sonido y tipografía: assets/CREDITS.md).
// ============================================================

import { icon } from './hd2d/icons.js';

const images = new Map();
const manifest = [];

function img(key, src) { manifest.push({ key, src }); }

// --- Manifiesto ---
for (const id of ['sword', 'staff', 'bow', 'dagger', 'plate', 'robe', 'leather', 'chest', 'scroll']) img(`item-${id}`, icon(id));

export function loadAll(onProgress) {
  let done = 0;
  return Promise.all(manifest.map(m => new Promise(res => {
    const i = new Image();
    i.onload = i.onerror = () => {
      images.set(m.key, i);
      done++;
      onProgress?.(done / manifest.length);
      res();
    };
    i.src = m.src;
  })));
}

export function get(key) { return images.get(key); }
