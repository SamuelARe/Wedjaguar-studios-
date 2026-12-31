// Construye la escena: muros móviles, puertas, refugio, vegetación, cielo y objetos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './laberinto.js';
import * as X from './texturas.js';
const { N, T, ALTO, C, id, mundo, azar } = L;

// El ruido se lee de una textura 3D: es mucho más barato que calcularlo en cada píxel.
export const tN = { value: (() => { const d = new Uint8Array(32 ** 3), r = azar(17); for (let i = 0; i < d.length; i++) d[i] = r() * 255; const t = new THREE.Data3DTexture(d, 32, 32, 32); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; })() };
export const RUIDO = `
uniform highp sampler3D tN;
float n3(vec3 p){return texture(tN,p*.03125).r;}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}`;
// Añade a un material estándar la posición en el mundo y un retoque del color difuso.
function retoca(mat, frag, vert = '', uniforms = {}, decl = '') {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { tN });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM; uniform float tiempo;' )
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec4 wm = modelMatrix * instanceMatrix * vec4(transformed,1.); vec3 ori = (modelMatrix*instanceMatrix*vec4(0,0,0,1)).xyz;
      #else
        vec4 wm = modelMatrix * vec4(transformed,1.); vec3 ori = wm.xyz;
      #endif
      vM = wm.xyz; ${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;' + decl + RUIDO)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + frag);
  };
  mat.customProgramCacheKey = () => frag + vert; return mat;
}
export const tiempo = { value: 0 };

function uvCaja(g, k = T) {                         // proyección de caja en metros
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (b > a && b > c) { u[i * 2] = x / k; u[i * 2 + 1] = z / k; } else if (a > c) { u[i * 2] = z / k * Math.sign(n.getX(i)); u[i * 2 + 1] = y / k; } else { u[i * 2] = x / k * Math.sign(n.getZ(i)); u[i * 2 + 1] = y / k; } }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g;
}
const caja = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), V = new THREE.Vector3();
const pon = (im, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => im.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V.set(sx, sy, sz)));

// Lote: instancias agrupadas por baldosa; solo se suben a la tarjeta las de baldosas visibles.
class Lote {
  constructor(geo, mat, items, sombra) {             // items: [baldosa, x, y, z, rx, ry, rz, sx, sy?, sz?]
    items.sort((a, b) => a[0] - b[0]); const n = items.length; this.src = new Float32Array(n * 16); this.ini = new Int32Array(N * N + 1).fill(0); this.dens = 1;
    items.forEach((a, i) => { const [k, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx] = a; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V.set(sx, sy, sz)).toArray(this.src, i * 16); this.ini[k + 1]++; }); for (let i = 0; i < N * N; i++) this.ini[i + 1] += this.ini[i];
    this.m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.frustumCulled = false; this.m.castShadow = !!sombra; this.m.receiveShadow = true;
  }
  ver(vis, bx = -99, bz = 0) { const o = this.m.instanceMatrix.array; let c = 0; for (let k = 0; k < N * N; k++) { if (!vis[k]) continue; const a = this.ini[k], b = a + Math.ceil((this.ini[k + 1] - a) * this.dens * (this.lejos && bx > -99 ? [1, 1, 1, .8, .6, .45, .4][Math.min(6, Math.max(Math.abs(k % N - bx), Math.abs((k / N | 0) - bz)))] : 1)); if (b > a) { o.set(this.src.subarray(a * 16, b * 16), c * 16); c += b - a; } }
    this.m.count = c; this.m.visible = c > 0; const t = this.m.instanceMatrix; t.clearUpdateRanges(); t.addUpdateRange(0, c * 16); t.needsUpdate = true; }
}
const casilla = (x, z) => id(Math.min(N - 1, Math.max(0, L.baldosa(x))), Math.min(N - 1, Math.max(0, L.baldosa(z))));
const cilindro = (a, b, r1, r2, seg = 9) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r1, d.length(), seg, 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(...a.clone().add(b).multiplyScalar(.5).toArray()); return g; };

export const cache = {};                          // las texturas se reutilizan entre partidas
const cargaTex = async (n, k, srgb) => { const t = await new THREE.TextureLoader().loadAsync(`tex/${n}${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const juegoTex = async (n, k) => { const [map, normalMap, roughnessMap] = await Promise.all([cargaTex(n + '_c', k, true), cargaTex(n + '_n', k), cargaTex(n + '_r', k)]); return { map, normalMap, roughnessMap }; };
export async function crear(scene, semilla, avance, ligera) {
  const rnd = azar(semilla + 3), W = { semilla, lotes: [], obst: [], cajas: [], inter: [], escondites: [], lug: L.lugares(semilla), pat: [0, 1, 2].map(k => L.patron(semilla, k)) };
  const respiro = async (p, t) => { avance(p, t); await new Promise(r => setTimeout(r, 20)); };
  await respiro(.05, 'Tallando la piedra'); const k1 = ligera ? '_1k' : ''; if (!cache.p) [cache.p, cache.s, cache.g] = await Promise.all([juegoTex('muro', k1), juegoTex('suelo', k1), cargaTex('hierba_c', '', true)]);
  const tP = cache.p, tS = cache.s, tG = { value: cache.g }, lote = (...a) => { const l = new Lote(...a); W.lotes.push(l); scene.add(l.m); return l; }; W.lote = lote;
  await respiro(.52, 'Forjando el metal'); const tM = cache.m ||= X.metal(), tC = cache.c ||= X.corteza();
  await respiro(.68, 'Dejando crecer la hiedra'); const tH = cache.h ||= X.hojas(true), tF = cache.f ||= X.hojas(false);
  await respiro(.78, 'Levantando los muros');

  const MX = W.extra = new Set();
  const matP = retoca(new THREE.MeshStandardMaterial({ ...tP, normalScale: new THREE.Vector2(1.25, 1.25), envMapIntensity: .9 }), `
    float a1=n3(vM*.13), a2=n3(vM*.55+9.), ch=n3(vec3(vM.x*1.7,vM.y*.09,vM.z*1.7));
    diffuseColor.rgb*=.78+.62*a1;
    diffuseColor.rgb*=mix(1.,.5,smoothstep(.52,.8,ch)*smoothstep(1.,12.,vM.y));
    float mus=smoothstep(.42,.72,a2+smoothstep(3.6,0.,vM.y)*.4-.1+smoothstep(12.,14.2,vM.y)*.2);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.098,.035)*(.5+a1),mus*.62);
    diffuseColor.rgb*=mix(.5,1.,smoothstep(-.4,10.,vM.y))*mix(.55,1.,smoothstep(0.,.9,vM.y));`);
  W.matP = matP;
  // Baldosa de muro: bloque, zócalo, contrafuerte y cornisas.
  const bl = [caja(T, ALTO, T, 0, ALTO / 2, 0), caja(T + .5, 1.1, T + .5, 0, .55, 0), caja(T + .36, .5, T + .36, 0, 9.2, 0), caja(T + .6, .8, T + .6, 0, ALTO - .5, 0), caja(1.5, ALTO - 1, T + .4, 0, ALTO / 2, 0), caja(T + .4, ALTO - 1, 1.5, 0, ALTO / 2, 0)];
  for (let f = 0; f < 4; f++) for (const s of [-1.55, 1.55]) for (const [x, y, w, h] of [[0, 7.55, 1.3, .28], [-.5, 8.05, .3, .75], [.12, 8.3, 1, .26], [.48, 7.98, .26, .45]]) { const g = caja(w, h, .3, s + x, y, T / 2 + .1); g.rotateY(f * Math.PI / 2); bl.push(g); }
  const gM = uvCaja(mergeGeometries(bl));
  W.ranuras = []; W.alt = new Float32Array(N * N); const esp = new Set([...L.PUERTAS, W.lug.salida].map(p => id(p[0], p[1])));
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (!L.enRefugio(x, z) && !esp.has(id(x, z)) && !(x % 2 && z % 2)) W.ranuras.push([x, z]);
  W.muros = lote(gM, matP, W.ranuras.map(([x, z]) => [id(x, z), mundo(x), 0, mundo(z), 0, 0, 0, 1])); const orden = [...W.ranuras].sort((a, b) => id(...a) - id(...b));
  // Proyector de sombra: cajas simples e invisibles para todos los muros.
  W.somb = new THREE.InstancedMesh(caja(T, ALTO, T, 0, ALTO / 2, 0), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), orden.length); W.somb.castShadow = true; W.somb.frustumCulled = false; scene.add(W.somb);
  W.subir = () => { orden.forEach(([x, z], i) => { const y = W.alt[id(x, z)]; W.muros.src[i * 16 + 13] = y; pon(W.somb, i, mundo(x), y, mundo(z), 0, 0, 0, 1); }); W.somb.instanceMatrix.needsUpdate = true; W.muros.ver(W.vis); };
  // Baldosas visibles desde (px, pz): los muros tapan todo lo que hay detrás.
  W.vis = new Uint8Array(N * N).fill(1); const cruda = new Uint8Array(N * N); W.deRefugio = [];
  W.mirar = (px, pz) => { cruda.fill(0); W.verRef = false; const bx = mundo(L.baldosa(px)), bz = mundo(L.baldosa(pz));
    for (const [ox, oz] of [[0, 0], [-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) for (let a = 0; a < 256; a++) { const dx = Math.cos(a * .0245437) * .8, dz = Math.sin(a * .0245437) * .8; let x = bx + ox, z = bz + oz;
      for (let i = 0; i < 210; i++, x += dx, z += dz) { const tx = L.baldosa(x), tz = L.baldosa(z); if (tx < 0 || tz < 0 || tx >= N || tz >= N) break; const k = id(tx, tz); cruda[k] = 1; if (L.enRefugio(tx, tz)) W.verRef = true; else if (!(tx % 2 && tz % 2) && W.alt[k] > -.01 && !esp.has(k)) break; } }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let v = 0; for (let b = -1; b < 2 && !v; b++) for (let a = -1; a < 2; a++) if (x + a >= 0 && z + b >= 0 && x + a < N && z + b < N && cruda[id(x + a, z + b)]) { v = 1; break; } W.vis[id(x, z)] = v; }
    for (const l of W.lotes) l.ver(W.vis, L.baldosa(px), L.baldosa(pz)); for (const o of W.deRefugio) o.visible = W.verRef; for (const e of W.estelas) e.o.visible = !!W.vis[casilla(e.x, e.z)]; };
  W.seVe = (x, z) => !!W.vis[casilla(x, z)];
  W.poner = k => { W.k = k; const s = W.pat[k]; for (const [x, z] of W.ranuras) W.alt[id(x, z)] = s[id(x, z)] && !MX.has(id(x, z)) ? 0 : -ALTO - 1; W.subir(); };

  // Suelo: losas en el laberinto, hierba en el refugio.
  const gS = new THREE.PlaneGeometry(420, 420, 1, 1); gS.rotateX(-Math.PI / 2); const u = gS.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 84, u.getY(i) * 84);
  const R = (L.R1 - L.C + .5) * T, piso = new THREE.Mesh(gS, retoca(new THREE.MeshStandardMaterial({ ...tS, envMapIntensity: .7 }), `
    if(abs(vM.x+7.)<1.6&&abs(vM.z+8.)<1.6)discard;
    float g1=n3(vM*.16), g2=n3(vM*.9); vec2 q=abs(vM.xz); float re=smoothstep(${(R + 1.5).toFixed(1)},${(R - 1.5).toFixed(1)},max(q.x,q.y)+g2*2.);
    float ca=min(min(q.x,q.y),abs(length(vM.xz)-20.5)*1.25)+g1*3.4-1.; float ver=re*smoothstep(.9,2.2,ca)*smoothstep(3.6,5.6,length(vM.xz)+g2*2.);
    diffuseColor.rgb*=.8+.6*g1; vec3 cg=mix(texture2D(tG,vM.xz*.31).rgb,texture2D(tG,vM.zx*.113+.4).rgb,.45)*(.55+.6*g2);
    diffuseColor.rgb=mix(diffuseColor.rgb,cg*vec3(.6,.62,.42),max(ver,(1.-re)*smoothstep(.55,.72,g1+g2*.12)*.8));
    diffuseColor.rgb*=mix(.62,1.,re);`, '', { tG }, 'uniform sampler2D tG;')); piso.receiveShadow = true; scene.add(piso);

  // Hojas de las puertas: dos losas que salen de los muros.
  const matD = matP.clone(); matD.onBeforeCompile = matP.onBeforeCompile; matD.customProgramCacheKey = matP.customProgramCacheKey; matD.color.set(0xc9b9a4);
  const matHierro = new THREE.MeshStandardMaterial({ map: tM.map, normalMap: tM.normalMap, roughnessMap: tM.roughnessMap, metalness: .85, color: 0xb0a59a });
  const hoja = (px, pz, eje, met) => {
    const g = [], v = T / 2; for (const s of [-1, 1]) { const o = new THREE.Group(), b = new THREE.Mesh(uvCaja(mergeGeometries([caja(v, ALTO - 1.2, 1.7, 0, ALTO / 2 - .6, 0), ...[1.6, 4.4, 7.2, 10].map(y => caja(v, .55, 2.05, 0, y, 0))])), met ? matHierro : matD);
      const r = new THREE.Mesh(uvCaja(mergeGeometries([caja(.28, ALTO - 1.6, 2.2, -s * (v / 2 - .16), ALTO / 2 - .6, 0), ...[3, 5.8, 8.6].map(y => caja(.9, .9, 2.2, -s * .2, y, 0))]), 2), matHierro);
      b.castShadow = b.receiveShadow = r.castShadow = true; o.add(b, r); if (eje === 'z') o.rotation.y = -Math.PI / 2; g.push(o); scene.add(o); }
    const d = { x: px, z: pz, eje, ab: 1, mueve() { g.forEach((o, i) => { const s = i ? 1 : -1, k = s * (v / 2 + d.ab * v * .98); o.position.set(mundo(px) + (eje === 'x' ? k : 0), 0, mundo(pz) + (eje === 'z' ? k : 0)); }); } }; d.mueve(); return d;
  };
  W.puertas = L.PUERTAS.map(p => hoja(...p)); W.salida = hoja(W.lug.salida[0], W.lug.salida[1], W.lug.salida[2], true); W.salida.ab = 0; W.salida.mueve();
  const [sx, sz, , nx, nz] = W.lug.salida;          // luz blanca al otro lado de la salida
  const luzF = new THREE.Mesh(new THREE.PlaneGeometry(9, ALTO), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8), side: THREE.DoubleSide, fog: false })); luzF.position.set(mundo(sx) + nx * 5, ALTO / 2 - .4, mundo(sz) + nz * 5); luzF.rotation.y = nx ? Math.PI / 2 : 0; luzF.visible = false; scene.add(luzF); W.luzF = luzF;
  // Dintel sobre los pasos
  for (const [x, z, e] of [...L.PUERTAS, W.lug.salida]) { const m = new THREE.Mesh(uvCaja(caja(e === 'x' ? T : T + .8, 2.2, e === 'x' ? T + .8 : T, 0, ALTO - .3, 0)), matP); m.position.set(mundo(x), 0, mundo(z)); m.castShadow = m.receiveShadow = true; scene.add(m); }

  await respiro(.84, 'Dejando crecer la hiedra');
  // Hiedra: racimos sobre las caras de los postes fijos, cayendo desde arriba.
  const matH = retoca(new THREE.MeshStandardMaterial({ map: tH, alphaTest: .45, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .6 }), `diffuseColor.rgb*=(.62+.8*n3(vM*.7))*mix(.4,1.05,smoothstep(0.,10.,vM.y));`, `transformed.z+=sin(tiempo*1.3+ori.x+ori.y*2.)*.05*(uv.y-.5);`, { tiempo });
  const iv = [], cara = (x, z, a, denso) => { const n = 2 + rnd() * 3 | 0; for (let k = 0; k < n; k++) { const c = (rnd() - .5) * T, largo = 3 + rnd() * (denso ? 11 : 8), an = .6 + rnd() * 1.1; for (let y = ALTO + .3; y > ALTO - largo; y -= .5) { const w = c + (rnd() - .5) * an * 2, d = T / 2 + .34 + rnd() * .12; if (Math.abs(w) > T / 2 + .4) continue; iv.push([id(x, z), mundo(x) + Math.sin(a) * d + Math.cos(a) * w, y, mundo(z) + Math.cos(a) * d - Math.sin(a) * w, (rnd() - .5) * .5, a + (rnd() - .5) * .7, rnd() * 6.3, .9 + rnd() * .8]); } } };
  for (let z = 0; z < N; z += 2) for (let x = 0; x < N; x += 2) { if (L.enRefugio(x, z)) continue; for (let f = 0; f < 4; f++) if (rnd() < .52) cara(x, z, f * Math.PI / 2); }
  for (let k = L.R0; k <= L.R1; k++) { if (k === C || L.BRECHAS[0][0] === k || L.BRECHAS[4][0] === k) continue; const a = L.R0 - 1, b = L.R1 + 1; cara(k, a, 0, 1); cara(k, b, Math.PI, 1); cara(a, k, Math.PI / 2, 1); cara(b, k, -Math.PI / 2, 1); }
  lote(new THREE.PlaneGeometry(1, 1), matH, iv);

  // Escombros y matorrales en las esquinas de las celdas (siempre hay poste detrás).
  const gR = new THREE.IcosahedronGeometry(1, 1); { const p = gR.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = .78 + .3 * Math.sin(V.x * 3.1 + 1) * Math.cos(V.y * 2.7) + .12 * Math.sin(V.z * 6); V.multiplyScalar(k); p.setXYZ(i, V.x, V.y * .7, V.z); } }
  const pi = [], mat = [], celdas = [];
  for (let z = 1; z < N; z += 2) for (let x = 1; x < N; x += 2) if (!L.enRefugio(x, z)) celdas.push([x, z]);
  W.celdas = celdas;
  const usadas = new Set(W.lug.estelas.map(e => id(...e)));
  for (const [x, z] of celdas) {
    for (let k = 0; k < 9; k++) { const a = rnd() < .5 ? -1 : 1, b = rnd() < .5 ? -1 : 1, s = .08 + rnd() ** 3 * .5; pi.push([id(x, z), mundo(x) + a * (2.15 - rnd() * .7), s * .3, mundo(z) + b * (2.15 - rnd() * .7), rnd(), rnd() * 6, rnd(), s]); }
    if (rnd() < .2 && !usadas.has(id(x, z))) { const a = rnd() < .5 ? -1 : 1, b = rnd() < .5 ? -1 : 1, px = mundo(x) + a * 1.35, pz = mundo(z) + b * 1.35; W.escondites.push([px, pz]);
      for (let k = 0; k < 46; k++) { const q = rnd() * 6.3, d = Math.sqrt(rnd()) * 1.15, y = .3 + rnd() * 1.35; mat.push([id(x, z), px + Math.cos(q) * d * (1.15 - y * .3), y, pz + Math.sin(q) * d * (1.15 - y * .3), (rnd() - .5) * .9, rnd() * 6.3, rnd() * 6.3, .75 + rnd() * .5]); } }
  }
  { const px = -19.2, pz = 12.6; W.escondites.push([px, pz]); for (let k = 0; k < 60; k++) { const q = rnd() * 6.3, d = Math.sqrt(rnd()) * 1.2, y = .3 + rnd() * 1.4; mat.push([casilla(px, pz), px + Math.cos(q) * d, y, pz + Math.sin(q) * d, (rnd() - .5) * .9, rnd() * 6.3, rnd() * 6.3, .8 + rnd() * .5]); } }
  lote(uvCaja(gR, 1.4), matP, pi, true); lote(new THREE.PlaneGeometry(1, 1), matH, mat, true);
  await respiro(.9, 'Encendiendo el refugio'); refugio(scene, W, rnd, { tC, tF, matHierro, matP });
  estelas(scene, W); aldea(scene, W, rnd, tC, tM); W.poner(0); return W;
}

function refugio(scene, W, rnd, { tC, tF, matHierro, matP }) {
  const madera = new THREE.MeshStandardMaterial({ ...tC, color: 0xc7a988 }), tela = new THREE.MeshStandardMaterial({ color: 0x5a4c38, roughness: .95, side: THREE.DoubleSide }), tr = [], ho = [], v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const mete = (g, m, x = 0, y = 0, z = 0, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); W.deRefugio.push(o); return o; };
  // Árboles
  for (const [x, z, k] of [[-13, -13, 1.2], [-24, 25, 1.75], [-29, -28, 1.3], [-11, -27, 1], [29, -30, 1.1], [29, 27, 1.2], [-29, 13, 1], [29.5, 10, .95], [12, -28, .95], [-17, -7, .85], [-9, -17, .95], [16, 15, 1.15], [10, 17, .9], [17, 8, 1], [15, -17, .8], [-17, 17, 1.05]]) {
    const rama = (a, dir, len, r, n) => { const b = a.clone().addScaledVector(dir, len); tr.push(cilindro(a, b, r, r * .68, n > 1 ? 9 : 6));
      if (!n) { for (let i = 0; i < 9; i++) ho.push([b.x + (rnd() - .5) * 2.1 * k, b.y + (rnd() - .4) * 1.5 * k, b.z + (rnd() - .5) * 2.1 * k, (rnd() - .5) * 2, rnd() * 6.3, rnd() * 6.3, (1.1 + rnd() * .9) * k]); return; }
      for (let i = 0, m = n === 3 ? 4 : 3; i < m; i++) { const w = i / m * 6.3 + rnd(); rama(b, dir.clone().multiplyScalar(.75).add(v3(Math.cos(w) * .75, .25 + rnd() * .3, Math.sin(w) * .75)).normalize(), len * (.6 + rnd() * .15), r * .6, n - 1); } };
    rama(v3(x, -.2, z), v3((rnd() - .5) * .2, 1, (rnd() - .5) * .2).normalize(), 3 * k, .34 * k, 3); W.obst.push([x, z, .5 * k]);
  }
  mete(mergeGeometries(tr), madera);
  const matF = retoca(new THREE.MeshStandardMaterial({ map: tF, alphaTest: .45, side: THREE.DoubleSide, roughness: .7, envMapIntensity: .5 }), `diffuseColor.rgb*=.75+.8*n3(vM*.6);`, `transformed.xy+=sin(tiempo*1.1+ori.xz*.7)*.05;`, { tiempo });
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), matF, ho.length); ho.forEach((a, i) => pon(im, i, ...a)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); W.deRefugio.push(im);
  // Hierba
  const br = new THREE.BufferGeometry(), pv = [], nn = []; for (let i = 0; i < 5; i++) { const a = i * 1.3, x = Math.cos(a) * .09, z = Math.sin(a) * .09, dx = Math.cos(a + 1.5) * .018, dz = Math.sin(a + 1.5) * .018; pv.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x * 2.2, .8 + i * .05, z * 2.2); nn.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
  br.setAttribute('position', new THREE.Float32BufferAttribute(pv, 3)); br.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
  const matB = retoca(new THREE.MeshStandardMaterial({ color: 0x6b7a2e, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .4 }), `diffuseColor.rgb*=(.6+vM.y*2.2)*(.55+.8*n3(vM*.35)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.6,1.2,.7),n3(vM*1.7+4.)*.6);`, `transformed.xz+=vec2(sin(tiempo*1.7+ori.x*.6+ori.z*.4),cos(tiempo*1.4+ori.z*.7))*.16*position.y;`, { tiempo });
  const he = []; for (let i = 0; i < 52000 && he.length < 34000; i++) { const x = (rnd() - .5) * 63.5, z = (rnd() - .5) * 63.5; if (Math.abs(Math.hypot(x, z) - 20.5) < .9 + rnd() || Math.hypot(x - 21, z + 22) < 6.5 || (Math.abs(x + 22) < 3 && Math.abs(z + 22) < 2.6) || (Math.abs(x - 9) < 3.6 && Math.abs(z - 25) < 2) || (x > 22 && x < 30 && z > 3 && z < 7.6) || Math.min(Math.abs(x), Math.abs(z)) < 1.5 + rnd() * 1.2 || Math.hypot(x, z) < 4.6 + rnd() || (Math.abs(x + 7) < 2.1 && Math.abs(z + 8) < 2.1) || (x > 13.5 && x < 29.4 && z > -7.6 && z < -2.6) || Math.hypot(x - 5.5, z - 12) < 2.6) continue; he.push([casilla(x, z), x, 0, z, 0, rnd() * 6.3, 0, .8 + rnd() * .5, .22 + rnd() ** 2 * .45, .8 + rnd() * .5]); }
  // Matas al pie de los muros del laberinto
  for (const [cx, cz] of W.celdas) for (let g = 0, m = rnd() * 5 | 0; g < m; g++) { const gx = mundo(cx) + (rnd() < .5 ? -1 : 1) * (1.7 + rnd() * .5), gz = mundo(cz) + (rnd() < .5 ? -1 : 1) * (1.7 + rnd() * .5); for (let k = 0; k < 11; k++) he.push([id(cx, cz), gx + (rnd() - .5) * .8, 0, gz + (rnd() - .5) * .8, 0, rnd() * 6.3, 0, .8 + rnd() * .5, .25 + rnd() * .4, .8 + rnd() * .5]); }
  for (let i = 0; i < 260; i++) { const a = rnd() * 6.3, d = 6.1 + rnd() * .7, x = 21 + Math.cos(a) * d, z = -22 + Math.sin(a) * d; if (a > 2.7 && a < 3.6) continue; he.push([casilla(x, z), x, 0, z, 0, rnd() * 6.3, 0, 1.2, 1 + rnd() * 1.1, 1.2]); }
  W.hierba = W.lote(br, matB, he); W.hierba.lejos = true;
  // Cabañas de troncos
  const casa = (x, z, ry) => { const g = []; for (let s of [-1, 1]) for (let i = 0; i < 9; i++) { g.push(cilindro(v3(s * 2.1, .16 + i * .29, -1.9), v3(s * 2.1, .16 + i * .29, 1.9), .16, .16, 8)); }
    for (let i = 0; i < 9; i++) { g.push(cilindro(v3(-2.35, .16 + i * .29, -1.7), v3(2.35, .16 + i * .29, -1.7), .16, .16, 8)); for (const s of [-1, 1]) g.push(cilindro(v3(s * 2.35, .16 + i * .29, 1.7), v3(s * .75, .16 + i * .29, 1.7), .16, .16, 8)); }
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const y = 2.65 + i * .115, q = s * (2.75 - i * .235); g.push(caja(.36, .07, 5 + rnd() * .3, q, y, 0)); }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) g.push(caja(4 - i * .7, .24, .16, 0, 2.7 + i * .22, s * 1.7));
    mete(uvCaja(mergeGeometries(g.map(a => a.index ? a.toNonIndexed() : a)), 1.6), madera, x, 0, z, ry);
    const c = Math.cos(ry), s = Math.sin(ry), w = (a, b) => [x + a * c + b * s, z - a * s + b * c]; const caj = (a, b, hx, hz) => { const [px, pz] = w(a, b), k = Math.abs(c) > .5; W.cajas.push([px, pz, k ? hx : hz, k ? hz : hx]); };
    caj(-2.1, 0, .2, 1.9); caj(2.1, 0, .2, 1.9); caj(0, -1.7, 2.3, .2); caj(-1.55, 1.7, .8, .2); caj(1.55, 1.7, .8, .2); return w; };
  const w = casa(-13, 8, Math.PI / 2); casa(12, -11, 0); casa(-7, 15.5, Math.PI); casa(-27, -10, Math.PI / 2); casa(-27, 20, Math.PI / 2); casa(22, 26, Math.PI); casa(27, 17, -Math.PI / 2);
  // Hamaca dentro de la primera cabaña
  const hg = new THREE.PlaneGeometry(2.4, 1, 16, 4), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i); hp.setXYZ(i, x, .7 + x * x * .32 + y * y * .5, y); } hg.computeVertexNormals(); const [hx, hz] = w(0, -.8); mete(hg, tela, hx, 0, hz, Math.PI / 2); W.hamaca = [hx, hz];
  // Hoguera
  const fg = []; for (let i = 0; i < 7; i++) { const a = i * .9; fg.push(cilindro(v3(Math.cos(a) * .75, .05, Math.sin(a) * .75), v3(Math.cos(a + 2.7) * .1, .6, Math.sin(a + 2.7) * .1), .09, .07, 7)); }
  mete(mergeGeometries(fg), new THREE.MeshStandardMaterial({ ...tC, color: 0x443a34 }));
  const pg = []; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, g = new THREE.IcosahedronGeometry(.2 + rnd() * .09, 1); g.scale(1, .8, 1); g.translate(Math.cos(a) * 1.15, .1, Math.sin(a) * 1.15); pg.push(g); } mete(uvCaja(mergeGeometries(pg), 1.2), matP); W.obst.push([0, 0, 1.2]);
  const llama = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  llama.onBeforeCompile = s => { s.uniforms.tiempo = tiempo; s.uniforms.tN = tN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF;uniform float tiempo;' + RUIDO).replace('#include <map_fragment>', `float w=n3(vec3(vF.x*5.,vF.y*4.-tiempo*3.2,tiempo*.8)),w2=n3(vec3(vF.x*11.,vF.y*8.-tiempo*5.,3.));
    float x=abs(vF.x-.5+(w-.5)*.35*vF.y)*2.,f=smoothstep(1.,.15,x/(1.02-vF.y)*1.25)*smoothstep(0.,.1,vF.y)*smoothstep(1.,.45,vF.y+w2*.35); diffuseColor=vec4(mix(vec3(3.2,.55,.05),vec3(5.,2.6,.8),f*(1.-vF.y)),f);`); };
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.9), llama); f.position.y = 1; f.rotation.y = i * Math.PI / 3; scene.add(f); W.deRefugio.push(f); }
  W.fuego = new THREE.PointLight(0xff8a3c, 30, 26, 1.7); W.fuego.position.set(0, 1.5, 0); scene.add(W.fuego);
  // Bancos, cajas y torre de vigía
  const bg = []; for (const a of [.6, 2.6, 4.6]) { const x = Math.cos(a) * 3.1, z = Math.sin(a) * 3.1, t = v3(-Math.sin(a), 0, Math.cos(a)); bg.push(cilindro(v3(x, .28, z).addScaledVector(t, -1), v3(x, .28, z).addScaledVector(t, 1), .28, .26, 12)); W.obst.push([x, z, .55]); } mete(mergeGeometries(bg), madera);
  const cg = []; for (const [x, z, s, y] of [[9, 8.5, 1, 0], [10.1, 8.9, .8, 0], [9.3, 8.7, .7, 1], [-9, 4, .9, 0], [8.6, -7, .9, 0]]) { cg.push(caja(s, s, s, x, y + s / 2, z)); for (const e of [-1, 1]) cg.push(caja(s * 1.05, s * .1, s * 1.05, x, y + s / 2 + e * s * .46, z)); if (!y) W.cajas.push([x, z, s / 2, s / 2]); } mete(uvCaja(mergeGeometries(cg), 1.3), madera);
  const tg = [], tx = 9, tz = 3.5; for (const a of [-1, 1]) for (const b of [-1, 1]) { tg.push(cilindro(v3(tx + a * 1.5, 0, tz + b * 1.5), v3(tx + a * 1.1, 7.5, tz + b * 1.1), .13, .11, 7)); W.obst.push([tx + a * 1.5, tz + b * 1.5, .2]); }
  for (const y of [.2, 3.4]) for (const s of [-1, 1]) { tg.push(cilindro(v3(tx - 1.4, y, tz + s * 1.35), v3(tx + 1.3, y + 3, tz + s * 1.25), .07, .07, 6), cilindro(v3(tx + s * 1.35, y, tz - 1.4), v3(tx + s * 1.25, y + 3, tz + 1.3), .07, .07, 6)); }
  for (let i = 0; i < 9; i++) tg.push(caja(.32, .08, 3, tx - 1.4 + i * .35, 6, tz)); for (const s of [-1, 1]) tg.push(caja(3, .1, .1, tx, 7, tz + s * 1.3), caja(.1, .1, 3, tx + s * 1.3, 7, tz)); tg.push(caja(3.6, .1, 3.6, tx, 7.8, tz)); mete(uvCaja(mergeGeometries(tg.map(a => a.index ? a.toNonIndexed() : a)), 1.5), madera);
}

function estelas(scene, W) {
  const g = uvCaja(mergeGeometries([caja(1.5, .35, 1.1, 0, .17, 0), caja(1.15, 2.6, .55, 0, 1.6, 0), caja(1.35, .3, .75, 0, 2.95, 0)]), 3);
  W.estelas = W.lug.estelas.map(([x, z], i) => { const o = new THREE.Group(), b = new THREE.Mesh(g, W.matP); b.castShadow = b.receiveShadow = true; o.add(b);
    const m = new THREE.MeshBasicMaterial({ map: X.glifo(W.lug.clave[W.lug.orden[i]], W.lug.orden[i] + 1), color: new THREE.Color(.5, .17, .04), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const s of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.57), m); p.rotation.y = s; p.position.set(0, 1.75, s ? -.285 : .285); o.add(p); }
    o.position.set(mundo(x), 0, mundo(z)); o.rotation.y = i * .9 + .4; scene.add(o); W.obst.push([o.position.x, o.position.z, .75]);
    return { i, m, o, x: o.position.x, z: o.position.z, glifo: W.lug.clave[W.lug.orden[i]], orden: W.lug.orden[i], ver(on) { m.color.setRGB(...(on ? [2.6, 1.05, .3] : [.5, .17, .04])); } }; });
  const [sx, sz, , nx, nz] = W.lug.salida; W.panel = [mundo(sx) - nx * 2.6, mundo(sz) - nz * 2.6];
  const p = new THREE.Mesh(new THREE.TorusGeometry(.55, .09, 12, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .8, .2) })); p.position.set(mundo(sx) - nx * 1.15, 1.7, mundo(sz) - nz * 1.15); p.rotation.y = nx ? Math.PI / 2 : 0; scene.add(p); W.anillo = p;
}

const gI = {}; let matI;
export function objeto(tipo) {                      // botiquín, pila o bengala
  if (!matI) { const m = (c, r, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, emissive: c, emissiveIntensity: e }); matI = { b: m(0xd8d2c4, .6, .12), r: m(0xc0261a, .5, .5), n: m(0x22252a, .4, .3), a: m(0xe2a024, .35, .5) }; }
  const o = new THREE.Group(), a = (g, m) => { const k = new THREE.Mesh(g, matI[m]); k.castShadow = true; o.add(k); };
  if (tipo === 'botiquin') { a(caja(.46, .3, .2, 0, .15, 0), 'b'); a(caja(.2, .06, .21, 0, .16, 0), 'r'); a(caja(.06, .2, .21, 0, .16, 0), 'r'); a(caja(.16, .05, .05, 0, .33, 0), 'n'); }
  else if (tipo === 'comida') { a(new THREE.SphereGeometry(.11, 14, 10).translate(0, .1, 0), 'a'); a(new THREE.SphereGeometry(.09, 14, 10).translate(.17, .085, .05), 'r'); }
  else if (tipo === 'pila') { a(new THREE.CylinderGeometry(.09, .09, .26, 16).translate(0, .13, 0), 'n'); a(new THREE.CylinderGeometry(.092, .092, .1, 16).translate(0, .21, 0), 'a'); a(new THREE.CylinderGeometry(.03, .03, .04, 10).translate(0, .28, 0), 'b'); }
  else { a(new THREE.CylinderGeometry(.045, .045, .42, 12).rotateZ(1.35).translate(0, .09, 0), 'r'); a(new THREE.CylinderGeometry(.05, .05, .08, 12).rotateZ(1.35).translate(-.2, .045, 0), 'b'); }
  return o;
}

export function cielo() {
  const u = { sol: { value: new THREE.Vector3(0, 1, 0) }, cen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, cs: { value: new THREE.Color() }, noche: { value: 0 }, tiempo, tN };
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 sol,cen,hor,cs;uniform float noche,tiempo;${RUIDO}
    float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.;a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float y=max(v.y,0.),s=max(dot(v,sol),0.);vec3 c=mix(hor,cen,pow(y,.42));
    c+=cs*(pow(s,6.)*.22+pow(s,60.)*.5);c+=cs*smoothstep(.9994,.9998,s)*mix(14.,3.,noche);
    vec2 q=v.xz/(y+.14);float n=smoothstep(.46,.78,fb(vec3(q*1.1+tiempo*.006,tiempo*.004))),n2=fb(vec3(q*1.1+sol.xz*.12+tiempo*.006,tiempo*.004));
    vec3 nb=mix(hor*1.25+cs*.1*pow(s,3.),cen*.7+hor*.25,clamp(n2*1.3-.2,0.,1.));c=mix(c,nb,n*smoothstep(.02,.25,v.y)*.85);
    vec3 e=floor(v*190.);float st=step(.9975,h31(e))*h31(e+3.);c+=st*noche*(1.-n)*smoothstep(.05,.3,v.y)*1.4;c*=mix(1.,.22,smoothstep(0.,-.15,v.y));gl_FragColor=vec4(c,1.);}` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m); o.frustumCulled = false; o.renderOrder = -1; return { o, u };
}

// Noria, cocina, campana, muñeco de práctica y taller del epílogo
function aldea(scene, W, rnd, tC, tM) {
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z), mad = new THREE.MeshStandardMaterial({ ...tC, color: 0xc7a988 }), hie = new THREE.MeshStandardMaterial({ map: tM.map, normalMap: tM.normalMap, roughnessMap: tM.roughnessMap, metalness: .8, color: 0xc8b8a4 }), bro = new THREE.MeshStandardMaterial({ color: 0x9a6a2c, metalness: .9, roughness: .38, normalMap: tM.normalMap }), paja = new THREE.MeshStandardMaterial({ color: 0x5e4a26, roughness: .95 });
  const une = (l, k = 1.4) => uvCaja(mergeGeometries(l.map(a => a.index ? a.toNonIndexed() : a)), k), pon2 = (g, m, x = 0, y = 0, z = 0, padre = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; padre.add(o); if (padre === scene) W.deRefugio.push(o); return o; };
  // Pozo y plataforma de la noria
  const NX = -7, NZ = -8, HO = 26, pozo = []; for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(3.2, HO); g.translate(0, -HO / 2, -1.6); g.rotateY(i * Math.PI / 2); pozo.push(g); } pon2(uvCaja(mergeGeometries(pozo), 5), W.matP, NX, 0, NZ).castShadow = false;
  pon2(une([[0, -1.75, 3.9, .4], [0, 1.75, 3.9, .4], [-1.75, 0, .4, 3.9], [1.75, 0, .4, 3.9]].map(([x, z, a, b]) => caja(a, .22, b, x, .06, z))), W.matP, NX, 0, NZ);
  const pl = new THREE.Group(); pl.position.set(NX, 0, NZ); scene.add(pl); W.deRefugio.push(pl); const tb = []; for (let i = 0; i < 9; i++) tb.push(caja(.31, .09, 2.9, -1.36 + i * .34, -.02, 0)); for (const a of [-1.4, 1.4]) { tb.push(caja(2.9, .12, .14, 0, -.12, a)); for (const b of [-1.4, 1.4]) tb.push(cilindro(v3(a, 0, b), v3(a, 1, b), .05, .045, 7)); tb.push(caja(.06, .06, 2.8, a, .95, 0)); } tb.push(caja(.7, .55, .6, -.9, .3, -.95), caja(.5, .4, .5, .95, .22, -1)); pon2(une(tb), mad, 0, 0, 0, pl);
  const cu = pon2(mergeGeometries([-1.4, 1.4].flatMap(a => [-1.4, 1.4].map(b => cilindro(v3(a, .9, b), v3(a * .2, 34, b * .2), .022, .022, 5)))), paja, 0, 0, 0, pl); cu.castShadow = false; cu.visible = false;
  const fa = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.6, .8) })); fa.position.set(1.25, .85, -1.25); pl.add(fa); const rue = new THREE.Group(); rue.position.set(NX, 3.6, NZ - 2.5); const rg = [new THREE.TorusGeometry(2.5, .13, 8, 40), new THREE.TorusGeometry(2.1, .07, 6, 40), new THREE.CylinderGeometry(.28, .28, .5, 14).rotateX(Math.PI / 2)]; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a); if (i % 2 === 0) rg.push(cilindro(v3(0, 0, 0), v3(c * 2.5, n * 2.5, 0), .07, .06, 6)); const p = caja(.5, .3, .55); p.rotateZ(a); p.translate(c * 2.62, n * 2.62, 0); rg.push(p); } pon2(une(rg), mad, 0, 0, 0, rue); scene.add(rue); W.deRefugio.push(rue);
  pon2(une([-1, 1].flatMap(a => [cilindro(v3(a * 1.6, 0, a * .1 - .45), v3(0, 3.7, -.45), .14, .12, 8), cilindro(v3(a * 1.6, 0, .45), v3(0, 3.7, .45), .14, .12, 8)]).concat(cilindro(v3(0, 3.6, -.8), v3(0, 3.6, .8), .1, .1, 8))), mad, NX, 0, NZ - 2.5); W.obst.push([NX - 1.6, NZ - 2.5, .5], [NX + 1.6, NZ - 2.5, .5], [NX, NZ - 2.6, .7]);
  W.noria = { x: NX, z: NZ, pl, pon(y, giro) { pl.position.y = y; rue.rotation.z = giro; cu.visible = y < -.3; } };
  // Cocina: olla sobre el fuego, techo y mesa
  const KX = 5.5, KZ = 12; pon2(une([...[-1, 1].flatMap(a => [-1, 1].map(b => cilindro(v3(a * 1.8, 0, b * 1.5), v3(a * 1.8, 2.4, b * 1.5), .08, .07, 7))), ...Array.from({ length: 11 }, (_, i) => caja(.42, .06, 3.9, -2 + i * .4, 2.45 + Math.abs(i - 5) * -.05, 0)), caja(1.9, .09, .8, 0, .85, 1), caja(.1, .85, .1, -.8, .42, 1), caja(.1, .85, .1, .8, .42, 1)]), mad, KX, 0, KZ);
  pon2(mergeGeometries([new THREE.SphereGeometry(.42, 20, 12, 0, 6.3, 1.3, 1.85).translate(0, .75, 0), new THREE.TorusGeometry(.41, .035, 8, 24).rotateX(Math.PI / 2).translate(0, .86, 0)]), new THREE.MeshStandardMaterial({ color: 0x24211f, metalness: .7, roughness: .6, side: THREE.DoubleSide }), KX, 0, KZ - .5); const so = pon2(new THREE.CircleGeometry(.39, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a4a1c, roughness: .25 }), KX, .82, KZ - .5); so.castShadow = false;
  pon2(mergeGeometries(Array.from({ length: 6 }, (_, i) => cilindro(v3(Math.cos(i) * .5, .05, Math.sin(i) * .5), v3(0, .3, 0), .05, .04, 6))), new THREE.MeshStandardMaterial({ color: 0x5a2410, emissive: 0xff4a10, emissiveIntensity: .9 }), KX, 0, KZ - .5); W.obst.push([KX, KZ - .5, .65]); W.cajas.push([KX, KZ + 1, .95, .4]); W.cocina = [KX, KZ - .5];
  // Campana de los cinco toques
  pon2(une([cilindro(v3(-1, 0, 0), v3(-.85, 2.9, 0), .12, .1, 8), cilindro(v3(1, 0, 0), v3(.85, 2.9, 0), .12, .1, 8), caja(2.4, .2, .22, 0, 2.9, 0)]), mad, 5, 0, -5); W.campana = pon2(new THREE.LatheGeometry([[.05, 0], [.24, -.03], [.31, -.2], [.35, -.6], [.47, -.86], [.52, -.9], [.46, -.9]].map(p => new THREE.Vector2(...p)), 28), bro, 5, 2.75, -5); bro.side = THREE.DoubleSide; W.obst.push([4, -5, .2], [6, -5, .2]);
  // Muñeco de paja para practicar
  pon2(une([cilindro(v3(0, 0, 0), v3(0, 1.9, 0), .06, .05, 7), cilindro(v3(-.7, 1.35, 0), v3(.7, 1.35, 0), .05, .05, 7)]), mad, 4.5, 0, -18.5); pon2(mergeGeometries([new THREE.CylinderGeometry(.24, .32, .85, 12).translate(0, 1.1, 0), new THREE.SphereGeometry(.2, 14, 10).translate(0, 1.75, 0), new THREE.CylinderGeometry(.09, .13, .5, 8).rotateZ(1.57).translate(-.5, 1.35, 0), new THREE.CylinderGeometry(.09, .13, .5, 8).rotateZ(-1.57).translate(.5, 1.35, 0)]), paja, 4.5, 0, -18.5); W.muneco = [4.5, -18.5]; W.obst.push([4.5, -18.5, .4]);
  // Tocones para sentarse alrededor de la hoguera
  pon2(une([[3.9, 0], [2.8, 2.9], [-2.9, 2.7], [-4, 0], [-2.7, -3], [2.7, -3], [0, 4.2], [4.8, 2.2], [-4.8, 1.8], [-4.6, -2], [4.7, -1.8], [6.4, .2], [-6.3, -.2], [-5.6, 3.6], [6, 3.9]].map(([x, z], i) => cilindro(v3(x, 0, z), v3(x, .44, z), .27 + i % 3 * .02, .25, 12))), mad);
  // Maizal: tallo y hojas arqueadas
  { const vs = [], ix = [], cs = [], hoja = (y, a, l) => { const n = 6, b = vs.length / 3; for (let i = 0; i <= n; i++) { const t = i / n, w = .045 * Math.sin(Math.PI * Math.min(1, .18 + t * .82)) , r = .02 + l * t, h = y + l * (.95 * t - 1.35 * t * t), c = Math.cos(a), d = Math.sin(a); for (const s of [-1, 1]) { vs.push(c * r - d * w * s, h + .012 * (s > 0 ? 1 : 0), d * r + c * w * s); const k = .75 + .4 * t; cs.push(.2 * k, .36 * k, .09 * k); } if (i < n) ix.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2); } };
    for (let i = 0; i < 11; i++) hoja(.25 + i * .15, i * 2.6, .55 + .25 * Math.sin(i * .3)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ix); g.computeVertexNormals(); const t = cilindro(v3(0, 0, 0), v3(0, 2, 0), .024, .012, 6), n = t.attributes.position.count, q = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) q.setAttribute(k, t.attributes[k]); if (t.index) q.setIndex(t.index); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, i) => [.24, .33, .1][i % 3]), 3));
    const pl2 = [g.toNonIndexed(), q.index ? q.toNonIndexed() : q], todo = []; for (let f = 0; f < 4; f++) for (let c = 0; c < 22; c++) for (const p of pl2) { if (c === 9 || c === 10) continue;  const k = p.clone(); k.rotateY(f * 3.1 + c * 1.7); k.scale(1, .82 + ((f * 7 + c * 5) % 6) * .06, 1); k.translate(14.3 + c * .7 + Math.sin(f * 9 + c * 5) * .08, 0, -7 + f * 1.25 + Math.cos(c * 7 + f) * .08); todo.push(k); }
    pon2(mergeGeometries(todo), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .7 })); }
  // Mazorcas del huerto
  const mg = mergeGeometries([new THREE.SphereGeometry(.042, 12, 12).scale(1, 2.5, 1).rotateX(.35)]), mm = new THREE.MeshStandardMaterial({ color: 0xe0a82c, roughness: .5, emissive: 0x5a3a00, emissiveIntensity: .35 }); W.maiz = [[14.3, -7], [17.1, -5.75], [15.7, -4.5], [18.5, -7], [19.2, -3.25]].map(([x, z]) => { const o = pon2(mg, mm, x, 1.02, z + .11); return { x, z: z + .11, o }; });
  // Torres de fuego junto a las puertas: se encienden de noche
  W.antorchas = []; for (const [x, z] of [[3.6, -31], [-3.6, 31], [31, 3.6], [-31, -3.6]]) { pon2(cilindro(v3(0, 0, 0), v3(0, 2, 0), .07, .06, 7), mad, x, 0, z); const f = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8).scale(1, 1.7, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.2, .5) })); f.position.set(x, 2.15, z); scene.add(f); W.deRefugio.push(f); W.antorchas.push(f); W.obst.push([x, z, .2]); }
  // Estanque con muelle
  { const ex = 21, ez = -22, g = new THREE.CircleGeometry(6.1, 48).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 1; i < p.count; i++) { const k = 1 + .05 * Math.sin(i * .8) + .04 * Math.sin(i * 1.9 + 1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    const ag = retoca(new THREE.MeshStandardMaterial({ color: 0x0d2a28, roughness: .06, metalness: .25, envMapIntensity: 1.5 }), 'float on=n3(vec3(vM.xz*1.6+tiempo*.25,tiempo*.3));diffuseColor.rgb*=.6+.8*on;diffuseColor.rgb+=vec3(.05,.07,.04)*smoothstep(.72,.9,on);', '', { tiempo }, 'uniform float tiempo;'); const o = pon2(g, ag, ex, .06, ez); o.castShadow = false; W.obst.push([ex, ez, 6.2]);
    const pi = []; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, r = 6.25 + rnd() * .3, h = new THREE.IcosahedronGeometry(.28 + rnd() * .24, 1); h.scale(1, .6, 1); h.translate(Math.cos(a) * r, .08, Math.sin(a) * r); if (a < 2.75 || a > 3.55) pi.push(h); } pon2(uvCaja(mergeGeometries(pi), 1.2), W.matP, ex, 0, ez);
    const mu = []; for (let i = 0; i < 11; i++) mu.push(caja(.36, .07, 1.7, -7.4 + i * .4, .38, 0)); for (const a of [-7.2, -5.4, -3.6]) for (const s of [-.8, .8]) mu.push(cilindro(v3(a, -.2, s), v3(a, .8, s), .08, .07, 7)); mu.push(cilindro(v3(-3.7, .4, .5), v3(-1.6, 2, .5), .025, .01, 5)); pon2(une(mu), mad, ex, 0, ez); }
  // Carpintería: techo, banco, yunque y leña
  { const g = [...[-1, 1].flatMap(a => [-1, 1].map(b => cilindro(v3(a * 2.5, 0, b * 2), v3(a * 2.5, 2.7 - b * .25, b * 2), .1, .09, 7))), caja(2.4, .1, .8, 0, .9, -.6), caja(.12, .9, .6, -1, .45, -.6), caja(.12, .9, .6, 1, .45, -.6)]; for (let i = 0; i < 14; i++) { const t = caja(.42, .06, 4.9, -2.75 + i * .42, 0, 0); t.rotateX(.11); t.translate(0, 2.76, 0); g.push(t); } for (let i = 0; i < 12; i++) g.push(cilindro(v3(3.6 + i % 4 * .3 + (i / 4 | 0) * .15, .16 + (i / 4 | 0) * .27, -1.1), v3(3.6 + i % 4 * .3 + (i / 4 | 0) * .15, .16 + (i / 4 | 0) * .27, 1.1), .15, .14, 8)); g.push(caja(.5, .06, 1.7, .2, 1, -.6)); pon2(une(g), mad, -22, 0, -22);
    pon2(une([caja(.5, .16, .22, 0, .8, 0), caja(.24, .2, .16, 0, .64, 0), caja(.36, .1, .24, 0, .52, 0)]), hie, -20.6, 0, -21); pon2(une([cilindro(v3(0, 0, 0), v3(0, .48, 0), .26, .25, 12)]), mad, -20.6, 0, -21); W.cajas.push([-22, -22.6, 1.25, .45], [-17.9, -22, .7, 1.2]); W.obst.push([-20.6, -21, .35], [-24.5, -20, .2], [-19.5, -20, .2], [-24.5, -24, .2], [-19.5, -24, .2]); }
  // Comedor al aire libre con guirnalda de faroles
  { const g = [caja(6, .1, 1.1, 0, .82, 0), ...[-2.6, 2.6].map(a => caja(.14, .8, .9, a, .4, 0))]; for (const s of [-1, 1]) { g.push(caja(5.8, .09, .4, 0, .46, s * 1.05)); for (const a of [-2.5, 2.5]) g.push(caja(.12, .44, .36, a, .22, s * 1.05)); } const pp = [[-3.6, -2.2], [3.6, -2.2], [3.6, 2.2], [-3.6, 2.2]]; for (const [a, b] of pp) { g.push(cilindro(v3(a, 0, b), v3(a, 3, b), .08, .06, 7)); W.obst.push([9 + a, 25 + b, .15]); } pon2(une(g), mad, 9, 0, 25); W.cajas.push([9, 25, 3, 1.25]);
    const ba = []; for (let i = 0; i < 9; i++) { ba.push(new THREE.CylinderGeometry(.13, .08, .07, 14).translate(-2.5 + i * .62, .9, i % 2 ? .3 : -.3)); } pon2(mergeGeometries(ba), new THREE.MeshStandardMaterial({ color: 0x8a4a28, roughness: .5 }), 9, 0, 25);
    const fa2 = [], cu2 = []; const tira = (a, b, n) => { for (let i = 0; i < n; i++) { const p = k => { const t = k / n, q = a.clone().lerp(b, t); q.y -= Math.sin(t * Math.PI) * .55; return q; }, u = p(i), w = p(i + 1); cu2.push(cilindro(u, w, .012, .012, 4)); if (i) fa2.push(new THREE.SphereGeometry(.085, 10, 8).scale(1, 1.25, 1).translate(u.x, u.y - .13, u.z)); } };
    for (let i = 0; i < 4; i++) { const [a, b] = pp[i], [c, d] = pp[(i + 1) % 4]; tira(v3(9 + a, 3, 25 + b), v3(9 + c, 3, 25 + d), 7); } tira(v3(5.4, 3, 22.8), v3(3.7, 2.4, 13.5), 9); tira(v3(4, 2.9, -5), v3(7.6, 6.6, 2.1), 9); pon2(mergeGeometries(cu2), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 })).castShadow = false; W.matFarol = new THREE.MeshBasicMaterial({ color: 0xffffff }); const f = pon2(mergeGeometries(fa2), W.matFarol); f.castShadow = false; }
  // Calabazas, tendedero y flores
  { const g = [], h = []; for (let i = 0; i < 22; i++) { const x = 22.8 + rnd() * 6.4, z = 3.5 + rnd() * 3.6, r = .16 + rnd() * .17, s = new THREE.SphereGeometry(r, 16, 10), p = s.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), q = 1 - .13 * Math.abs(Math.sin(a * 4)); p.setXYZ(k, p.getX(k) * q * 1.2, p.getY(k) * .85, p.getZ(k) * q * 1.2); } s.computeVertexNormals(); s.translate(x, r * .75, z); g.push(s); h.push(cilindro(v3(x, r * 1.4, z), v3(x + .03, r * 1.4 + .1, z), .025, .018, 6)); for (let k = 0; k < 5; k++) { const c = new THREE.CircleGeometry(.17 + rnd() * .1, 7); c.rotateX(-1.3 + rnd() * .4); c.rotateY(rnd() * 6.3); c.translate(x + (rnd() - .5) * 1.1, .14 + rnd() * .12, z + (rnd() - .5) * 1.1); h.push(c); } }
    pon2(mergeGeometries(g), new THREE.MeshStandardMaterial({ color: 0xb8561a, roughness: .55 })); pon2(mergeGeometries(h.map(a => a.index ? a.toNonIndexed() : a)), new THREE.MeshStandardMaterial({ color: 0x3d5a22, roughness: .8, side: THREE.DoubleSide }));
    pon2(une([cilindro(v3(-23, 0, 14), v3(-23, 2.1, 14), .07, .06, 7), cilindro(v3(-16.5, 0, 21.5), v3(-16.5, 2.1, 21.5), .07, .06, 7), cilindro(v3(-23, 2, 14), v3(-16.5, 2, 21.5), .012, .012, 4)]), mad); W.obst.push([-23, 14, .15], [-16.5, 21.5, .15]);
    const an = Math.atan2(-7.5, 6.5); [0x7d3f2e, 0xb9a88a, 0x3d5a66, 0x8a6420, 0x5b6a4a].forEach((c, i) => { const p = new THREE.PlaneGeometry(1.05, 1.1, 8, 4), q = p.attributes.position; for (let k = 0; k < q.count; k++) q.setZ(k, Math.sin(q.getX(k) * 7 + i) * .06 * (.6 - q.getY(k))); p.computeVertexNormals(); p.rotateY(an); const t = .15 + i * .175; pon2(p, new THREE.MeshStandardMaterial({ color: c, roughness: .95, side: THREE.DoubleSide }), -23 + 6.5 * t, 1.44, 14 + 7.5 * t); });
    const fl = new THREE.InstancedMesh(new THREE.ConeGeometry(.055, .05, 6).rotateX(Math.PI), new THREE.MeshStandardMaterial({ roughness: .7 }), 420), K = [0xe8b23a, 0xc8503a, 0xe6ddd0, 0x8a5aa8].map(c => new THREE.Color(c)); let n = 0; for (let j = 0; j < 42; j++) { const cx = (rnd() - .5) * 60, cz = (rnd() - .5) * 60; if (Math.min(Math.abs(cx), Math.abs(cz)) < 3.2 || Math.hypot(cx, cz) < 7 || Math.abs(Math.hypot(cx, cz) - 20.5) < 2.4 || Math.hypot(cx - 21, cz + 22) < 8) continue; for (let k = 0; k < 10; k++) { pon(fl, n, cx + (rnd() - .5) * 1.6, .3 + rnd() * .2, cz + (rnd() - .5) * 1.6, rnd() * .5, rnd() * 6, 0, 1 + rnd() * .6); fl.setColorAt(n++, K[j % 4]); } } fl.count = n; fl.frustumCulled = false; scene.add(fl); W.deRefugio.push(fl); }
  // Gallinas sueltas
  { const b = mergeGeometries([new THREE.SphereGeometry(.15, 14, 10).scale(.85, .9, 1.25).translate(0, .28, 0), new THREE.SphereGeometry(.075, 12, 8).translate(0, .47, .16), new THREE.CylinderGeometry(.05, .09, .2, 9).rotateX(.5).translate(0, .38, .12), new THREE.ConeGeometry(.12, .24, 7).rotateX(-1.1).translate(0, .38, -.2)].map(a => a.toNonIndexed())), r = mergeGeometries([caja(.02, .06, .08, 0, .555, .16), caja(.015, .22, .015, -.05, .11, 0), caja(.015, .22, .015, .05, .11, 0), new THREE.ConeGeometry(.02, .06, 6).rotateX(1.57).translate(0, .465, .255)].map(a => a.index ? a.toNonIndexed() : a)), mr = new THREE.MeshStandardMaterial({ color: 0xc2551c, roughness: .6 });
    W.gallinas = [0x8a4a22, 0xd8cdb8, 0x2e2620, 0xa8642c, 0xd8cdb8, 0x6a3a1e].map((c, i) => { const o = pon2(b, new THREE.MeshStandardMaterial({ color: c, roughness: .9 }), -17 + i, 0, -17 - i % 3); pon2(r, mr, 0, 0, 0, o); return { o, t: i, a: i * 2, v: 0 }; }); }
  // Taller de la Relojera, lejos del laberinto
  const ta = W.taller = new THREE.Group(); ta.position.set(0, 0, 600); ta.visible = false; scene.add(ta); const sala = uvCaja(caja(16, 8, 26, 0, 4, 0)); sala.scale(-1, 1, 1); const nn = sala.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setX(i, -nn.getX(i)); pon2(sala, W.matP, 0, 0, 0, ta);
  const cg = document.createElement('canvas'); cg.width = cg.height = 1024; const c = cg.getContext('2d'); c.fillStyle = '#e9d6ab'; c.beginPath(); c.arc(512, 512, 505, 0, 7); c.fill(); c.strokeStyle = '#3a2410'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 14; c.beginPath(); c.arc(512, 512, 470, 0, 7); c.arc(512, 512, 300, 0, 7); c.stroke(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 - 1.571; c.save(); c.translate(512 + Math.cos(a) * 385, 512 + Math.sin(a) * 385); c.scale(1.15, 1.15); c.translate(-50, -50); c.lineWidth = 6; c.stroke(new Path2D(X.GLIFOS[i][1])); c.restore(); }
  const te = new THREE.CanvasTexture(cg); te.colorSpace = THREE.SRGBColorSpace; const es = new THREE.Mesh(new THREE.CircleGeometry(2.9, 64), new THREE.MeshBasicMaterial({ map: te, color: new THREE.Color(1.25, 1.05, .75) })); es.position.set(0, 4, -12.7); ta.add(es); pon2(new THREE.TorusGeometry(2.95, .2, 12, 64), bro, 0, 4, -12.7, ta); W.agujas = [[2.2, .13], [1.5, .2]].map(([l, a], i) => { const o = new THREE.Mesh(caja(a, l, .05, 0, l / 2 - .2, 0), new THREE.MeshStandardMaterial({ color: 0x1a120a, roughness: .5 })); o.position.set(0, 4, -12.55 + i * .06); ta.add(o); return o; });
  const eng = (r, n) => { const l = [new THREE.TorusGeometry(r, r * .12, 6, 40), new THREE.CylinderGeometry(r * .2, r * .2, .3, 14).rotateX(Math.PI / 2)]; for (let i = 0; i < n; i++) { const g = caja(r * .17, r * .24, .24, 0, r * 1.14, 0); g.rotateZ(i / n * 6.283); l.push(g); } for (let i = 0; i < 5; i++) { const g = caja(r * .1, r, .12, 0, r * .5, 0); g.rotateZ(i / 5 * 6.283); l.push(g); } return mergeGeometries(l.map(a => a.index ? a.toNonIndexed() : a)); };
  W.engranes = [[-5.4, 3, 1.6, 18], [5.5, 5, 1.9, 20], [-5.6, 6.3, 1, 12], [5.3, 2, 1, 12]].map(([x, y, q, n], i) => { const o = pon2(eng(q, n), bro, x, y, -12.4, ta); o.userData.v = (i % 2 ? -.5 : .5) / q; return o; }); for (const x of [-6, 6]) for (const z of [-6, 0, 6]) { const o = new THREE.Mesh(caja(.3, .9, .3), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, .8) })); o.position.set(x * 1.27, 3.4, z); ta.add(o); } pon2(une([caja(3, .12, 1.2, 0, .9, 0), caja(.12, .9, .12, -1.3, .45, 0), caja(.12, .9, .12, 1.3, .45, 0)]), mad, 0, 0, -8.5, ta);
}
