// Toda estela y la salida deben ser alcanzables desde el refugio en los tres patrones.
import * as L from '../js/laberinto.js'; let mal = 0, max = 0;
for (let s = 0; s < 1500; s++) { const g = L.lugares(s); for (let k = 0; k < 3; k++) { const p = L.patron(s, k), b = (x, z) => p[L.id(x, z)] && !(x === g.salida[0] && z === g.salida[1]); for (const q of [...g.estelas, g.salida]) { const r = L.ruta(b, 15, 15, q[0], q[1]); if (!r) mal++; else max = Math.max(max, r.length * L.T); } } }
console.log('inalcanzables', mal, 'ruta más larga (m)', max); process.exit(mal ? 1 : 0);
