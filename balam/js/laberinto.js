// Generación del laberinto: rejilla de N x N baldosas con un refugio abierto en el centro.
export const N = 31, T = 5, ALTO = 14, C = 15;      // baldosas, metros por baldosa, altura de muro, centro
export const R0 = 9, R1 = 21;                      // el refugio ocupa las baldosas R0..R1
export const PUERTAS = [[C, R0 - 1, 'x'], [C, R1 + 1, 'x'], [R0 - 1, C, 'z'], [R1 + 1, C, 'z']]; // eje en que se deslizan las hojas
export const BRECHAS = [11, 19].flatMap(k => [[k, R0 - 1], [k, R1 + 1], [R0 - 1, k], [R1 + 1, k]]); // muros que caen la quinta noche
export const id = (x, z) => x + z * N;
export const mundo = t => (t - C) * T;
export const baldosa = m => Math.round(m / T) + C;
export const enRefugio = (x, z) => x >= R0 && x <= R1 && z >= R0 && z <= R1;

export function azar(semilla) {                     // mulberry32
  let a = semilla >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Los tres patrones de una partida comparten postes, estelas y salida; solo cambian los muros intermedios.
export function patron(semilla, k) {
  const r = azar(semilla * 7 + k * 1013 + 5), s = new Uint8Array(N * N).fill(1);
  for (let z = R0; z <= R1; z++) for (let x = R0; x <= R1; x++) s[id(x, z)] = 0;
  const pila = [[C, R0 - 2]]; s[id(C, R0 - 2)] = 0;
  while (pila.length) {
    const [x, z] = pila[pila.length - 1];
    const v = DIR.filter(([a, b]) => { const p = x + a * 2, q = z + b * 2;
      return p > 0 && q > 0 && p < N && q < N && s[id(p, q)]; });
    if (!v.length) { pila.pop(); continue; }
    const [a, b] = v[r() * v.length | 0];
    s[id(x + a, z + b)] = 0; s[id(x + a * 2, z + b * 2)] = 0; pila.push([x + a * 2, z + b * 2]);
  }
  // Atajos: rompen callejones para que siempre haya por dónde huir.
  for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++)
    if ((x + z) % 2 && s[id(x, z)] && !(x >= R0 - 1 && x <= R1 + 1 && z >= R0 - 1 && z <= R1 + 1) && r() < .13) s[id(x, z)] = 0;
  for (const [x, z] of PUERTAS) s[id(x, z)] = 0;    // los pasos los cierran las hojas
  return s;
}

export function lugares(semilla) {
  const r = azar(semilla + 77), par = (a, b) => 2 * (a + (r() * (b - a + 1) | 0)) + 1;
  const estelas = [[par(0, 3), par(0, 3)], [par(11, 14), par(0, 3)], [par(0, 3), par(11, 14)], [par(11, 14), par(11, 14)]];
  const p = par(3, 11), lado = r() * 4 | 0;
  const salida = [[p, 0, 'x', 0, -1], [p, N - 1, 'x', 0, 1], [0, p, 'z', -1, 0], [N - 1, p, 'z', 1, 0]][lado];
  const baraja = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clave = baraja(8).slice(0, 4), orden = baraja(4);   // estela i muestra el glifo clave[orden[i]]
  return { estelas, salida, clave, orden };
}

export function ruta(bloq, ax, az, bx, bz) {        // BFS; devuelve baldosas desde a (excluida) hasta b
  if (ax === bx && az === bz) return [];
  const prev = new Int32Array(N * N).fill(-1), cola = [id(ax, az)]; prev[cola[0]] = cola[0];
  for (let i = 0; i < cola.length; i++) {
    const c = cola[i], x = c % N, z = c / N | 0;
    if (x === bx && z === bz) { const o = []; let k = c; while (k !== cola[0]) { o.push([k % N, k / N | 0]); k = prev[k]; } return o.reverse(); }
    for (const [a, b] of DIR) { const p = x + a, q = z + b;
      if (p < 0 || q < 0 || p >= N || q >= N) continue; const n = id(p, q);
      if (prev[n] < 0 && !bloq(p, q)) { prev[n] = c; cola.push(n); } }
  }
  return null;
}
export function visible(bloq, ax, az, bx, bz) {     // línea de visión en metros
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / .6);
  for (let i = 1; i < n; i++) { const t = i / n; if (bloq(baldosa(ax + (bx - ax) * t), baldosa(az + (bz - az) * t))) return false; }
  return true;
}
