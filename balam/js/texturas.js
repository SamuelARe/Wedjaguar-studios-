// Texturas generadas al cargar (metal, corteza, hojas, glifos). La piedra y el suelo son fotos: ver herramientas/hornea.py.
import * as THREE from 'three';
import { azar } from './laberinto.js';

const S = 1024, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export function fbm(per, oct, seed, s = S) {        // ruido fractal que encaja en los bordes
  const o = new Float32Array(s * s); let amp = 1, tot = 0;
  for (let k = 0; k < oct; k++, per *= 2, amp *= .5) {
    const r = azar(seed + k * 91), l = Float32Array.from({ length: per * per }, r); tot += amp;
    for (let y = 0; y < s; y++) { const v = y / s * per, y0 = v | 0, y1 = (y0 + 1) % per, f = v - y0, fy = f * f * (3 - 2 * f);
      for (let x = 0; x < s; x++) { const u = x / s * per, x0 = u | 0, x1 = (x0 + 1) % per, g = u - x0, fx = g * g * (3 - 2 * g);
        const a = l[x0 + y0 * per], b = l[x1 + y0 * per], c = l[x0 + y1 * per], d = l[x1 + y1 * per];
        o[x + y * s] += amp * (a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy); } }
  }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
function textura(data, s, color) {
  const t = new THREE.DataTexture(data, s, s); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function juego(h, pinta, fuerza, s = S) {           // pinta(i, x, y) -> [r, g, b, rugosidad]
  const c = new Uint8Array(s * s * 4), n = new Uint8Array(s * s * 4), g = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = x + y * s, k = i * 4, p = pinta(i, x, y);
    c[k] = p[0]; c[k + 1] = p[1]; c[k + 2] = p[2]; c[k + 3] = 255;
    g[k] = 255; g[k + 1] = Math.min(255, p[3] * 255); g[k + 2] = 0; g[k + 3] = 255;
    const dx = (h[(x + 1) % s + y * s] - h[(x + s - 1) % s + y * s]) * fuerza, dy = (h[x + (y + 1) % s * s] - h[x + (y + s - 1) % s * s]) * fuerza;
    const l = 127.5 / Math.hypot(dx, dy, 1);
    n[k] = 127.5 - dx * l; n[k + 1] = 127.5 - dy * l; n[k + 2] = 127.5 + l; n[k + 3] = 255;
  }
  return { map: textura(c, s, true), normalMap: textura(n, s), roughnessMap: textura(g, s) };
}

export function corteza() {
  const s = 512, a = fbm(8, 5, 411, s), h = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = x + y * s; h[i] = Math.abs(Math.sin(x / s * 44 + a[i] * 9)) * .6 + a[i] * .4; }
  return juego(h, i => { const t = 40 + h[i] * 85; return [t, t * .8, t * .62, .92]; }, 5, s);
}
export function metal() {                           // acero negro con rosetas de jaguar incandescentes
  const s = 512, a = fbm(6, 6, 511, s), f = fbm(64, 2, 7, s), h = new Float32Array(s * s), e = new Uint8Array(s * s * 4), r = azar(4), ros = [];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) ros.push([(i + .5 * (j % 2) + r() * .3) / 5, (j + r() * .3) / 5, .055 + r() * .025, r() * 6.3]);
  const m = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = x + y * s;
    for (const [u, v, q, w] of ros) { let dx = x / s - u, dy = y / s - v; dx -= Math.round(dx); dy -= Math.round(dy);
      const d = Math.hypot(dx, dy); if (d > .1) continue; const an = Math.atan2(dy, dx) + w, z = d + (a[i] - .5) * .035;
      m[i] = Math.max(m[i], sm(.011, .005, Math.abs(z - q * .8)) * sm(-.45, .05, Math.sin(an * 3))); }
    h[i] = a[i] * .35 + f[i] * .08 - m[i] * .5; const k = i * 4; e[k] = m[i] * 255; e[k + 1] = m[i] * 86; e[k + 2] = m[i] * 14; e[k + 3] = 255; }
  const t = juego(h, i => { const o = sm(.55, .7, a[i]), b = 58 + (a[i] - .5) * 60; return [b + o * 46, b + o * 14, b + 2 - o * 10, .34 + o * .4 + f[i] * .12]; }, 5, s);
  t.emissiveMap = textura(e, s, true); return t;
}

const lienzo = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function hojas(hiedra) {
  const s = 512, [c, g] = lienzo(s), r = azar(hiedra ? 3 : 8);
  g.fillStyle = 'rgba(38,52,20,.01)'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < (hiedra ? 95 : 130); i++) {
    const a = r() * 6.3, d = Math.sqrt(r()) * s * .4, x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, q = (hiedra ? 34 : 24) * (.6 + r() * .7), l = 16 + r() * 20 + i * .09;
    g.save(); g.translate(x, y); g.rotate(r() * 6.3); g.fillStyle = `hsl(${72 + r() * 28},${34 + r() * 20}%,${l}%)`; g.beginPath();
    if (hiedra) for (let k = 0; k <= 40; k++) { const t = k / 40 * 6.283, m = q * (.62 + .38 * Math.abs(Math.cos(t * 2.5))); g.lineTo(Math.cos(t) * m, Math.sin(t) * m); }
    else { g.moveTo(0, -q); g.quadraticCurveTo(q * .6, 0, 0, q); g.quadraticCurveTo(-q * .6, 0, 0, -q); }
    g.fill(); g.strokeStyle = `hsla(75,35%,${l + 14}%,.7)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -q * .85); g.lineTo(0, q * .85); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Ocho glifos originales, trazados en un cuadro de 100 x 100.
export const GLIFOS = [
  ['Ojo', 'M8 50Q50 8 92 50Q50 92 8 50M50 32A18 18 0 1 0 50.1 32M50 46V54'],
  ['Pirámide', 'M8 86H92M18 86V66H34V46H50V26M82 86V66H66V46H50M42 26H58V12H42Z'],
  ['Espiral', 'M50 50Q58 42 62 52Q62 68 46 66Q28 60 34 40Q46 20 68 30Q88 46 78 72Q58 94 30 84Q8 66 14 36'],
  ['Colmillo', 'M14 16H86M24 16Q24 56 40 86Q46 50 44 16M76 16Q76 56 60 86Q54 50 56 16'],
  ['Sol', 'M50 32A18 18 0 1 0 50.1 32M50 6V20M50 80V94M6 50H20M80 50H94M19 19L29 29M71 71L81 81M81 19L71 29M29 71L19 81'],
  ['Luna', 'M66 10A42 42 0 1 0 66 90A34 34 0 0 1 66 10M80 42V58M72 50H88'],
  ['Serpiente', 'M10 84H40V62H18V40H60V62H84V18H56M56 18L68 8M56 18L68 28'],
  ['Lluvia', 'M10 22H90M20 36V56M40 36V76M60 36V56M80 36V76M10 90Q30 74 50 90Q70 106 90 90'],
];
export function glifo(i, orden) {                   // orden: puntos de 1 a 4 sobre el glifo
  const [c, g] = lienzo(256, 384); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 384);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round';
  for (let k = 0; k < orden; k++) { g.beginPath(); g.arc(128 + (k - (orden - 1) / 2) * 46, 56, 14, 0, 7); g.fill(); }
  g.translate(33, 130); g.scale(1.9, 1.9); g.lineWidth = 5; g.stroke(new Path2D(GLIFOS[i][1]));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
