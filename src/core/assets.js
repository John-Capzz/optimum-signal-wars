// Image loading with graceful fallbacks. Brand images live in public/assets/brand.
import { getRegion } from '../data/regions.js';

const BASE = import.meta.env.BASE_URL || '/';
export const BRAND = {
  logo: `${BASE}assets/brand/optimum-logo.jpg`,
  logoAlpha: `${BASE}assets/brand/optimum-logo-alpha.png`,
  mascot: `${BASE}assets/brand/mascot.jpg`,
  mascotHead: `${BASE}assets/brand/mascot-head.png`,
  sachet: `${BASE}assets/brand/sachet.jpg`,
  turbocard: `${BASE}assets/brand/turbocard.jpg`,
};

export const images = {};

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => { console.warn('[assets] failed to load', src); resolve(null); };
    img.src = src;
  });
}

/** Preload brand images, reporting progress 0..1. Never rejects. */
export async function preloadBrand(onProgress = () => {}) {
  const entries = Object.entries(BRAND);
  let done = 0;
  await Promise.all(entries.map(async ([k, src]) => {
    images[k] = await loadImage(src);
    onProgress(++done / entries.length);
  }));
  return images;
}

const flagCache = new Map();
/** Returns an Image (possibly still loading) or null for unknown codes. */
export function flagImage(code) {
  if (!code) return null;
  if (flagCache.has(code)) return flagCache.get(code);
  const r = getRegion(code);
  if (!r?.flag) { flagCache.set(code, null); return null; }
  const img = new Image();
  img.src = r.flag;
  img.onerror = () => flagCache.set(code, null);
  flagCache.set(code, img);
  return img;
}
export const flagReady = (img) => !!img && img.complete && img.naturalWidth > 0;
