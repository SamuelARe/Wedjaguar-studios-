// Habitantes del refugio: cuerpos con esqueleto y animación calculada por código.
import * as THREE from 'three';
import { tN, RUIDO } from './mundo.js';

let D; const geos = {}, PI = Math.PI;
const bin = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export async function cargar() {
  if (D) return; D = (await import('../datos/gente.js')).default;
  for (const [k, c] of Object.entries(D)) geos[k] = c.lods.map(l => { const g = new THREE.BufferGeometry(), p = Float32Array.from(bin(l.p, Int16Array), v => v / 10000), at = (n, a, s, nm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, nm));
    at('position', p, 3); at('normal', bin(l.m, Int8Array), 3, true); at('skinIndex', bin(l.h, Uint8Array), 4); at('skinWeight', bin(l.w, Uint8Array), 4, true); at('reg', Float32Array.from(bin(l.r, Uint8Array)), 1); g.setIndex(new THREE.BufferAttribute(bin(l.i, Uint16Array), 1)); g.computeBoundingSphere(); g.boundingSphere.radius = 2; return g; });
}
// Paleta por zona: piel, camisa, pantalón, botas, cinturón, blanco del ojo, iris, cejas, labios, pelo
function material(pal, cara, calvo) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8, envMapIntensity: .8 }), P = { value: pal.map(c => new THREE.Color(c)) }, K = { value: cara };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { P, tN, K, calvo: { value: calvo ? 1 : 0 }, PC: { value: P.value[7] }, PL: { value: P.value[8] } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float reg;uniform vec3 P[10];varying vec3 vC,vQ;varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nint k=int(reg+.5);vC=P[k];vQ=position;vR=vec3(k==0||k==8?1.:0.,k==1||k==2?1.:0.,k==5||k==6?1.:0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC,vQ;varying vec3 vR;uniform float K[5],calvo;uniform vec3 PC,PL;' + RUIDO)
      .replace('#include <map_fragment>', `float t1=n3(vQ*9.),t2=n3(vQ*34.+7.),t3=n3(vec3(vQ.x*420.,vQ.y*420.,vQ.z*420.));
      diffuseColor.rgb=vC*mix(1.,(.62+.5*t1+.2*t2)*(.86+.28*t3),max(vR.y,.35*(1.-vR.x-vR.z)));
      diffuseColor.rgb*=mix(1.,.86+.28*t2,vR.x);
      if(vR.x>.5&&vQ.y>K[1]-.14){float ax=abs(vQ.x)/K[0],dy=vQ.y-K[1],fr=smoothstep(K[2]-.045,K[2]-.02,vQ.z),pe=n3(vec3(vQ.x*900.,vQ.y*260.,3.));
      float ce=fr*smoothstep(.0052,.0022,abs(dy-.0215-.004*sin((ax-.35)*2.))*mix(1.,1.7,smoothstep(1.1,1.8,ax)))*smoothstep(.32,.5,ax)*smoothstep(1.85,1.5,ax);diffuseColor.rgb=mix(diffuseColor.rgb,PC,ce*(.55+.4*pe));
      vec2 bo=vec2(vQ.x/.026,(vQ.y-K[3])/.0105);float la=smoothstep(1.05,.7,length(bo))*step(K[4]+.004,vQ.z);diffuseColor.rgb=mix(diffuseColor.rgb,PL,la*.6);
      float li=vQ.z>K[2]-.055?.062:vQ.z>K[2]-.125?.03:-.07;float cu=smoothstep(li-.012,li+.004,dy+(pe-.5)*.012)*step(.0,dy+.075)*(1.-step(2.15,ax)*step(dy,.03));diffuseColor.rgb=mix(diffuseColor.rgb,PC,cu*mix(.92,.3,calvo));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,.88,.84),fr*smoothstep(.03,.005,length(vec2(abs(vQ.x)-.036,dy+.036)))*.6);} diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.12,.07),vR.y*smoothstep(.62,.95,t1+.25*smoothstep(1.,.1,vQ.y))*.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.78,.95,vR.y),.52+.15*t2,vR.x);roughnessFactor=mix(roughnessFactor,.12,vR.z);')
      .replace('#include <normal_fragment_maps>', `{float hb=(n3(vQ*vec3(20.,13.,20.))*.012+t3*.0009)*vR.y+(t3*.0006)*vR.x+n3(vQ*vec3(260.,40.,260.))*.0035*step(vR.x+vR.y+vR.z,.01);
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(hb)*r1+dFdy(hb)*r2);normal=normalize(abs(dt)*normal-gr);}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vC*vR.x*.035*vec3(1.,.45,.3);'); };
  m.customProgramCacheKey = () => 'persona'; return m;
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), q = () => new THREE.Quaternion(), A = q(), B = q(), F = q();
// Pose: y=altura, c=inclinación, e=espalda, g=giro, hx/hy=cabeza, brazos (adelante, afuera, codo, giro), piernas (muslo, rodilla), dedos (índice y medio, resto)
const BASE = { y: 0, c: 0, e: .03, g: 0, hx: 0, hy: 0, la: 0, lo: .1, lc: .22, lg: 0, ra: 0, ro: .1, rc: .22, rg: 0, lm: 0, lr: .04, rm: 0, rr: .04, ld: .35, lt: .35, rd: .35, rt: .35, ab: -.075 };
const CL = Object.keys(BASE);

export class Persona {
  constructor(scene, nombre, tipo, pal, x, z) {
    Object.assign(this, { nombre, x, z, rumbo: Math.random() * 6, anim: 'quieto', vel: 0, fase: Math.random() * 6, t: Math.random() * 20, semilla: Math.random() * 1000 | 0, destino: null, mano: 0, scene, corre: false }); this.p = { ...BASE };
    this.g = new THREE.Group(); const hs = D[tipo].huesos, bones = hs.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }); this.h = Object.fromEntries(bones.map(b => [b.name, b]));
    hs.forEach(([, p, ...v], i) => { if (p < 0) { bones[i].position.set(...v); this.g.add(bones[i]); } else { const w = hs[p].slice(2); bones[i].position.set(v[0] - w[0], v[1] - w[1], v[2] - w[2]); bones[p].add(bones[i]); } }); this.g.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(bones), mat = material(pal, D[tipo].cara, tipo === 'fuerte'); this.lod = geos[tipo].map((g, i) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.visible = !i; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.7); this.g.add(m); return m; });
    const pos = n => new THREE.Vector3(...hs.find(h => h[0] === n).slice(2)); this.alto = pos('head').y + .2; this.br = {};
    for (const s of ['l', 'r']) { const d = pos('lowerarm_' + s).sub(pos('upperarm_' + s)).normalize(), ab = q().setFromUnitVectors(d, new THREE.Vector3(0, -1, 0)), dm = pos('middle_01_' + s).sub(pos('hand_' + s)).normalize(), eje = new THREE.Vector3().crossVectors(dm, new THREE.Vector3(0, -1, 0)).normalize(); const d2 = pos('hand_' + s).sub(pos('lowerarm_' + s)).normalize(); this.br[s] = { ab, inv: ab.clone().invert(), an: q().setFromUnitVectors(d2, new THREE.Vector3(0, -1, 0)), eje }; }
    this.dedos = {}; for (const s of ['l', 'r']) this.dedos[s] = [['index', 'middle'], ['ring', 'pinky']].map(l => l.flatMap(n => [1, 2, 3].map(i => this.h[`${n}_0${i}_${s}`])));
    this.y0 = this.h.pelvis.position.y; scene.add(this.g); this.pinta(0, true);
  }
  mira(x, z) { this.objR = Math.atan2(x - this.x, z - this.z); }
  ve(x, z, corre = false, alLlegar) { this.destino = [x, z]; this.corre = corre; this.alLlegar = alLlegar; this.atasco = 0; }
  // m: {choca, jx, jz (jugador)}; lejos: metros a la cámara
  paso(dt, m) {
    this.t += dt; let quiere = 0;
    if (this.destino) { let dx = this.destino[0] - this.x, dz = this.destino[1] - this.z; const d = Math.hypot(dx, dz);
      if (d < (this.cerca || .35)) { this.destino = null; const f = this.alLlegar; this.alLlegar = null; f?.(); }
      else { quiere = this.corre ? 5.6 : 1.45; let a = Math.atan2(dx, dz); if (this.desvio > 0) { this.desvio -= dt; a += this.lado * 1.25; } this.objR = a; } }
    if (this.objR !== undefined) { let k = this.objR - this.rumbo; k = Math.atan2(Math.sin(k), Math.cos(k)); this.rumbo += k * Math.min(1, dt * 6); if (Math.abs(k) > 1.2) quiere *= .25; }
    this.vel += (quiere - this.vel) * Math.min(1, dt * 6); if (!quiere && this.vel < .05) this.vel = 0;
    if (this.vel > 0) { const [x, z] = m.choca(this.x + Math.sin(this.rumbo) * this.vel * dt, this.z + Math.cos(this.rumbo) * this.vel * dt, .34), real = Math.hypot(x - this.x, z - this.z) / dt; this.fase += real * dt * (this.corre ? 1.95 : 2.5); if (real < this.vel * .35) { this.atasco += dt; if (this.atasco > .35) { this.atasco = 0; this.desvio = .7 + Math.random() * .6; this.lado = Math.random() < .5 ? -1 : 1; } } this.x = x; this.z = z; }
    this.g.visible = this.oculta ? false : m.seVe(this.x, this.z); if (!this.g.visible) return;
    const l = Math.hypot(m.jx - this.x, m.jz - this.z), i = l > 15 ? 1 : 0; this.lod[0].visible = !i; this.lod[1].visible = !!i; this.espera = (this.espera || 0) - dt; if (l > 20 && this.espera > 0) { this.g.position.set(this.x, this.alt || 0, this.z); return; } this.espera = .06;
    if (l < 5 && this.vel < .3 && this.anim !== 'trabaja') { let k = Math.atan2(m.jx - this.x, m.jz - this.z) - this.rumbo; k = Math.atan2(Math.sin(k), Math.cos(k)); this.veHy = Math.abs(k) < 1.5 ? Math.max(-1, Math.min(1, k)) : 0; } else this.veHy = 0;
    this.pinta(l > 20 ? .06 : dt);
  }
  meta() {                                           // pose deseada según la acción
    const o = { ...BASE }, t = this.t, s = Math.sin; o.e += s(t * 1.6) * .012; o.hx = s(t * .7) * .04; o.hy = (this.veHy || 0) + s(t * .37 + this.semilla) * .12; o.g = s(t * .5) * .03; o.la = s(t * .8) * .03; o.ra = s(t * .8 + 1) * .03;
    if (this.vel > .15) { const c = Math.min(1, Math.max(0, (this.vel - 1.6) / 3)), k = Math.min(1, this.vel / 1.2), f = this.fase, am = (.42 + c * .45) * k, L = s(f), R = -L;
      o.lm = L * am + c * .15; o.rm = R * am + c * .15; o.lr = .08 + Math.max(0, Math.cos(f)) * (.75 + c * .95) * k; o.rr = .08 + Math.max(0, -Math.cos(f)) * (.75 + c * .95) * k; o.la = -L * (.4 + c * .6) * k; o.ra = -R * (.4 + c * .6) * k; o.lc = .3 + c * 1.2; o.rc = .3 + c * 1.2; o.e = .04 + c * .22; o.g = -L * .1; o.y = -Math.abs(L) * .035 * k - c * .02; if (this.lleva) { o.ra = .5; o.rc = 1.3; } return o; }
    switch (this.anim) {
      case 'habla': { const a = s(t * 2.3) * .5 + s(t * 3.7) * .3; o.ra = .35 + a * .22; o.rc = 1.35 + a * .3; o.ro = .22 + s(t * 1.9) * .1; o.la = .12 + s(t * 1.7) * .1; o.lc = .7 + s(t * 2.1) * .25; o.rd = o.rt = .2; o.hx = s(t * 3.1) * .06; break; }
      case 'escucha': o.lc = o.rc = 1.75; o.la = o.ra = .28; o.lo = o.ro = -.05; o.lg = o.rg = .95; o.hx = .05 + s(t * 1.3) * .03; break;
      case 'trabaja': { const k = (s(t * 2.4) + 1) / 2, b = k * k * (3 - 2 * k); o.c = .3; o.e = .5 - b * .28; o.la = 1.05 + b * .95; o.ra = .8 + b * 1.05; o.lc = .55; o.rc = .75; o.lo = -.12; o.ro = -.1; o.lg = .3; o.rg = .3; o.hx = .1; o.lm = .3; o.lr = .3; o.rm = -.12; o.rr = .16; o.y = -.05; o.ld = o.lt = o.rd = o.rt = 1.35; break; }
      case 'cocina': { o.ra = .75; o.rc = 1.0; o.ro = .1 + s(t * 2.6) * .16; o.rg = Math.cos(t * 2.6) * .22; o.la = .3; o.lc = 1; o.e = .22; o.hx = .3; o.rd = o.rt = 1.2; break; }
      case 'sienta': o.y = -this.y0 + .5; o.lm = 1.5; o.rm = 1.42; o.lr = 1.45; o.rr = 1.3; o.ab = .06; o.e = .2; o.la = o.ra = .65; o.lc = o.rc = .75; o.lg = o.rg = .3; o.hx = -.05 + s(t * .6) * .05; break;
      case 'aplaude': { const k = (s(t * 11) + 1) * .12; o.la = o.ra = .95; o.lc = o.rc = 1.25; o.lg = o.rg = .55 - k; o.y = Math.abs(s(t * 5.5)) * .03; break; }
      case 'saluda': o.ra = .2; o.ro = 2.1; o.rc = .7 + s(t * 7) * .35; o.rd = o.rt = .05; break;
      case 'ofrece': o.ra = 1.15; o.rc = .35; o.rd = o.rt = .15; o.e = .3; o.c = .12; break;
      case 'tira': { const k = s(t * 5) * .1; o.c = -.28 + k; o.e = .1; o.la = 1.25; o.ra = 1.15; o.lc = .55 - k; o.rc = .75 - k; o.lg = o.rg = .35; o.lm = .55; o.lr = .75; o.rm = -.05; o.rr = .5; o.y = -.13; o.ld = o.lt = o.rd = o.rt = 1.4; break; }
      case 'caido': o.y = -this.y0 + .16; o.c = -1.45; o.la = o.ra = .5; o.lo = o.ro = .6; o.lm = .3; o.lr = .5; break;
      case 'agacha': o.y = -.42; o.lm = 1.6; o.lr = 2; o.rm = .6; o.rr = 2; o.c = .15; o.e = .35; o.hx = -.3; o.lc = o.rc = 1.2; o.la = o.ra = .4; break;
      case 'manos': { const c = (t % 3.4), n = Math.floor(t / 3.4); o.ra = .75; o.rg = .15; if (c < 1.8) { o.rc = 1.15 + Math.abs(s(c / .6 * PI)) * .55; o.rd = o.rt = 1.5; } else { this.mano = this.fija ?? (n * 7 + this.semilla * 13 + (n * n)) % 3; o.rc = .95; } this.ponMano(o, c >= 1.8); o.lc = 1.3; o.la = .35; o.lg = .6; o.e = .16; o.hx = .22; o.hy = 0; break; }
      case 'muestra': o.ra = .8; o.rc = .95; o.rg = .1; o.e = .12; this.ponMano(o, true); break;
    } return o;
  }
  ponMano(o, abre) { if (!abre) return; if (this.mano === 0) o.rd = o.rt = 1.5; else if (this.mano === 1) o.rd = o.rt = .02; else { o.rd = .02; o.rt = 1.5; } } // 0 piedra, 1 papel, 2 tijeras
  pinta(dt, ya) {
    const o = this.meta(), p = this.p, k = ya ? 1 : 1 - Math.exp(-dt * (this.vel > .15 ? 16 : 9)), h = this.h; for (const c of CL) p[c] += (o[c] - p[c]) * k;
    this.g.position.set(this.x, this.alt || 0, this.z); this.g.rotation.y = this.rumbo; h.pelvis.position.y = this.y0 + p.y; h.pelvis.rotation.set(p.c, 0, 0);
    h.spine_01.rotation.set(p.e * .3, p.g * .4, 0); h.spine_02.rotation.set(p.e * .35, p.g * .4, 0); h.spine_03.rotation.set(p.e * .35, p.g * .2, 0); h.neck_01.rotation.set(p.hx * .4 - p.e * .3 - p.c * .4, p.hy * .4, 0); h.head.rotation.set(p.hx * .6 - p.e * .3 - p.c * .4, p.hy * .6, 0);
    for (const s of ['l', 'r']) { const b = this.br[s], sg = s === 'l' ? 1 : -1, a = p[s + 'a'], ou = p[s + 'o'], co = p[s + 'c'], gi = p[s + 'g'];
      h['upperarm_' + s].quaternion.copy(A.setFromAxisAngle(X, -a)).multiply(B.setFromAxisAngle(Z, sg * ou)).multiply(B.setFromAxisAngle(Y, -sg * gi)).multiply(b.ab);
      h['lowerarm_' + s].quaternion.copy(b.inv).multiply(A.setFromAxisAngle(X, -co)).multiply(b.an);
      this.dedos[s].forEach((l, i) => { F.setFromAxisAngle(b.eje, p[s + (i ? 't' : 'd')]); l.forEach(d => d.quaternion.copy(F)); });
      F.setFromAxisAngle(b.eje, p[s + 't'] * .3); h['thumb_02_' + s].quaternion.copy(F); h['thumb_03_' + s].quaternion.copy(F);
      const m = p[s + 'm'], r = p[s + 'r']; h['thigh_' + s].rotation.set(-m - p.c, 0, sg * p.ab); h['calf_' + s].rotation.set(r, 0, 0); h['foot_' + s].rotation.set(Math.max(-.6, Math.min(.5, m - r)) * .8, 0, -sg * p.ab); }
  }
  quita() { this.scene.remove(this.g); }
}
