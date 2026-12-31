// El Balam: jaguar mecánico que caza por vista y oído dentro del laberinto.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as L from './laberinto.js';
import * as S from './sonido.js';
const { mundo, baldosa } = L;

const bola = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 18, 12); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const hueso = (r1, r2, l, x = 0) => { const g = new THREE.CylinderGeometry(r1, r2, l, 10); g.translate(x, -l / 2, 0); return g; };
const placa = (w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d, 2, 1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getX(i) / w; p.setY(i, p.getY(i) - k * k * h * 3); } g.rotateX(rx); g.translate(x, y, z); g.computeVertexNormals(); return g; };
const pua = (r, h, x, y, z, rx, rz = 0) => { const g = new THREE.ConeGeometry(r, h, 7); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
let R;
export function recursos(tM) {                      // geometrías compartidas; el frente mira a +z
  const piel = new THREE.MeshStandardMaterial({ ...tM, metalness: .82, emissive: 0xffffff, emissiveIntensity: .75 });
  const acero = new THREE.MeshStandardMaterial({ map: tM.map, roughnessMap: tM.roughnessMap, normalMap: tM.normalMap, metalness: .95, color: 0xcfc6ba, roughness: .8 });
  const hojaF = new THREE.MeshStandardMaterial({ color: 0xe6e0d4, metalness: .9, roughness: .22 });
  for (const t of Object.values(tM)) if (t.isTexture) { t.repeat.set(2, 1.6); t.needsUpdate = true; }
  R = { piel, acero, hojaF,
    torso: mergeGeometries([bola(.36, 0, 0, .5, 1, 1.12, 1.2), bola(.31, 0, -.02, 0, .95, .95, 1.6), bola(.34, 0, .02, -.55, .95, 1.02, 1.15), bola(.25, 0, .16, .88, .9, .9, 1.4), ...[-1, 1].flatMap(s => [bola(.2, s * .27, .06, .56, .75, 1.35, 1.1), bola(.23, s * .24, .04, -.6, .7, 1.3, 1.15)])]),
    lomo: mergeGeometries([...Array(10).keys()].map(i => placa(.34 - Math.abs(i - 4) * .018, .045, .2, 0, .39 - Math.abs(i - 6) * .012, .78 - i * .17, -.22)).concat([...Array(7).keys()].flatMap(i => [-1, 1].map(s => { const g = new THREE.TorusGeometry(.33, .022, 6, 14, 1.9); g.rotateZ(s > 0 ? -1.2 : 2.45); g.translate(0, -.01, .3 - i * .1); return g; })))),
    craneo: mergeGeometries([bola(.23, 0, .05, 0, .98, .86, 1.1), bola(.145, 0, -.03, .24, 1, .78, 1.2), bola(.1, .15, -.02, .1, .8, 1, 1.2), bola(.1, -.15, -.02, .1, .8, 1, 1.2)]),
    cresta: mergeGeometries([placa(.2, .03, .34, 0, .235, .05, .3), placa(.12, .03, .22, 0, .1, .31, .35), pua(.075, .15, .15, .25, -.07, -.25, -.3), pua(.075, .15, -.15, .25, -.07, -.25, .3), bola(.04, 0, .045, .41, 1.3, .8, .8)]),
    quijada: mergeGeometries([placa(.19, .06, .32, 0, -.02, .17), bola(.09, 0, -.03, .28, 1, .5, 1)]),
    dientes: mergeGeometries([pua(.022, .13, .075, -.13, .36, Math.PI), pua(.022, .13, -.075, -.13, .36, Math.PI), ...[-1, 1].flatMap(s => [.3, .24, .18].map(z => pua(.012, .055, s * .1, -.105, z, Math.PI)))]),
    dientesB: mergeGeometries([pua(.018, .1, .06, .05, .31, 0), pua(.018, .1, -.06, .05, .31, 0)]),
    muslo: mergeGeometries([bola(.15, 0, -.1, 0, .8, 1.7, 1.15), hueso(.1, .065, .46)]), cana: mergeGeometries([bola(.075, 0, 0, 0), hueso(.066, .045, .42), bola(.06, 0, -.12, -.03, .8, 2, 1)]),
    pata: mergeGeometries([bola(.095, 0, .015, .05, 1.05, .6, 1.4), bola(.05, 0, .02, -.03)]), garras: mergeGeometries([-1, 0, 1].map(i => pua(.016, .1, i * .055, -.01, .2, 1.9))), cola: hueso(.05, .04, .27) };
}
const malla = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };

export class Balam {
  constructor(scene, x, z) {
    const piel = this.piel = R.piel.clone(), g = this.g = new THREE.Group(), c = this.c = new THREE.Group(); g.add(c); c.add(malla(R.torso, piel), malla(R.lomo, R.acero));
    this.ojo = new THREE.MeshBasicMaterial({ color: 0 }); this.cab = new THREE.Group(); this.cab.position.set(0, .2, 1.2); this.cab.add(malla(R.craneo, piel), malla(R.cresta, R.acero), malla(R.dientes, R.hojaF));
    this.mand = new THREE.Group(); this.mand.position.set(0, -.12, .06); this.mand.add(malla(R.quijada, R.acero), malla(R.dientesB, R.hojaF)); this.cab.add(this.mand);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.032, 10, 8), this.ojo); e.scale.set(1.3, .75, 1); e.position.set(s * .105, .085, .205); this.cab.add(e); } c.add(this.cab);
    this.patas = [[-.25, .52, 0], [.25, .52, Math.PI], [-.24, -.62, Math.PI * 1.15], [.24, -.62, Math.PI * .15]].map(([px, pz, f]) => { const h = new THREE.Group(), r = new THREE.Group(), t = new THREE.Group(); h.position.set(px, -.08, pz); r.position.y = -.45; t.position.y = -.41; h.add(malla(R.muslo, piel), r); r.add(malla(R.cana, R.acero), t); t.add(malla(R.pata, piel), malla(R.garras, R.hojaF)); c.add(h); return { h, r, t, f, at: pz < 0 }; });
    this.cola = []; let p = c; for (let i = 0; i < 7; i++) { const s = new THREE.Group(); s.position.set(0, i ? -.26 : .12, i ? 0 : -.95); if (!i) s.rotation.x = 1; s.add(malla(R.cola, i % 2 ? R.acero : piel)); s.scale.setScalar(i ? .96 : 1); p.add(s); this.cola.push(s); p = s; }
    g.scale.setScalar(1.28); this.x = x; this.z = z; this.rumbo = Math.random() * 6; this.estado = 'dormido'; this.fase = 0; this.vel = 0; this.camino = []; this.reloj = 0; this.perdido = 0; this.ataque = 0; this.voz = 0; this.desp = 0; scene.add(g); this.anima(0, 0);
  }
  oye(x, z) { if (this.estado === 'patrulla' || this.estado === 'investiga') { this.estado = 'investiga'; this.meta = [x, z]; this.camino = []; this.reloj = 0; } }
  // j: jugador {x,z,ruido,oculto,luz,agachado,aSalvo}; m: {bloq, choca, bengalas, noche}
  paso(dt, j, m) {
    const dx = j.x - this.x, dz = j.z - this.z, d = Math.hypot(dx, dz), pan = m.pan(this.x, this.z), vol = Math.max(0, 1 - d / 45) ** 2;
    this.ataque -= dt; this.voz -= dt; this.reloj -= dt;
    if (!m.noche) { this.estado = 'dormido'; } else if (this.estado === 'dormido') { this.estado = 'patrulla'; this.voz = Math.random() * 6; }
    let quiere = 0;
    if (this.estado !== 'dormido') {
      const los = !j.aSalvo && L.visible(m.bloq, this.x, this.z, j.x, j.z), frente = (dx * Math.sin(this.rumbo) + dz * Math.cos(this.rumbo)) / (d || 1);
      const alcance = j.luz ? 34 : j.agachado ? 11 : 21, ve = los && (j.oculto ? d < 2 : d < alcance && (frente > .15 || d < 4.5));
      if (this.estado !== 'aturdido') {
        if (ve) { if (this.estado !== 'caza') { S.rugido(.25 + vol * .5, pan); this.voz = 5; } this.estado = 'caza'; this.perdido = 0; this.meta = [j.x, j.z]; }
        else if (this.estado === 'caza') { this.perdido += dt; if (!j.oculto && this.perdido < 1.2) this.meta = [j.x, j.z]; if (this.perdido > 4 || j.aSalvo) { this.estado = 'investiga'; this.camino = []; this.reloj = 0; } }
        else if (!j.aSalvo && j.ruido > d) this.oye(j.x + (Math.random() - .5) * 4, j.z + (Math.random() - .5) * 4);
      }
      const b = m.bengalas.find(b => Math.hypot(b.x - this.x, b.z - this.z) < 8 && L.visible(m.bloq, this.x, this.z, b.x, b.z));
      if (b && this.estado !== 'aturdido') { this.estado = 'aturdido'; this.fin = 4.5; this.huye = b; S.acecho(vol, pan); }
      if (this.estado === 'aturdido') { this.fin -= dt; const a = Math.atan2(this.x - this.huye.x, this.z - this.huye.z); this.gira(a, dt, 4); quiere = 2.4; if (this.fin <= 0) { this.estado = 'investiga'; this.camino = []; this.reloj = 0; } }
      else {
        const v = m.nivel; quiere = this.estado === 'caza' ? 5.5 + v * .25 : this.estado === 'investiga' ? 3.6 : 2.1;
        let ox, oz;
        if (this.estado === 'caza' && ve && d < 7) { ox = j.x; oz = j.z; this.camino = []; if (d < 1.9) { quiere = 0; if (this.ataque <= 0) { this.ataque = 1.5; this.salto = .45; m.muerde(this); } } }
        else {
          if (this.reloj <= 0 || !this.camino.length) {
            if (this.estado === 'patrulla' || !this.meta) { const c = m.celdas[Math.random() * m.celdas.length | 0]; if (!this.camino.length) this.camino = this.busca(m, ...c); }
            else { const nx = baldosa(this.meta[0]), nz = baldosa(this.meta[1]); this.camino = this.busca(m, nx, nz); if (!this.camino.length && this.estado === 'investiga') { this.estado = 'patrulla'; this.meta = null; } }
            this.reloj = this.estado === 'caza' ? .45 : 2.5;
          }
          const p = this.camino[0]; if (p) { ox = mundo(p[0]); oz = mundo(p[1]); if (Math.hypot(ox - this.x, oz - this.z) < 1) this.camino.shift(); } else quiere = 0;
        }
        if (ox !== undefined) { const a = Math.atan2(ox - this.x, oz - this.z), q = this.gira(a, dt, this.estado === 'caza' ? 7 : 3.5); if (q > .9) quiere *= .3; }
      }
      if (this.voz <= 0) { this.voz = 5 + Math.random() * 7; S.acecho(vol * .8, pan); }
    }
    this.vel += (quiere - this.vel) * Math.min(1, dt * 4);
    const [nx, nz] = m.choca(this.x + Math.sin(this.rumbo) * this.vel * dt, this.z + Math.cos(this.rumbo) * this.vel * dt, .95); this.x = nx; this.z = nz;
    const f0 = Math.floor(this.fase / Math.PI); this.fase += this.vel * dt * 2.25; if (Math.floor(this.fase / Math.PI) !== f0 && this.vel > .5) S.zarpa(vol * (this.vel > 4 ? .8 : .4), pan);
    this.desp += ((this.estado === 'dormido' ? 0 : 1) - this.desp) * Math.min(1, dt * 1.2); this.g.visible = m.seVe(this.x, this.z); if (this.g.visible) this.anima(dt); else this.g.position.set(this.x, 0, this.z);
  }
  busca(m, x, z) { return L.ruta(m.bloq, baldosa(this.x), baldosa(this.z), x, z) || []; }
  gira(a, dt, v) { let q = a - this.rumbo; q = Math.atan2(Math.sin(q), Math.cos(q)); this.rumbo += q * Math.min(1, dt * v); return Math.abs(q); }
  anima(dt) {
    const w = this.desp, k = Math.min(1, this.vel / 2), corre = Math.min(1, Math.max(0, (this.vel - 3) / 3)), t = performance.now() / 1000; this.salto = Math.max(0, (this.salto || 0) - dt);
    const s = Math.sin(this.salto / .45 * Math.PI) * (this.salto > 0 ? 1 : 0), bob = Math.sin(this.fase * 2) * .035 * k;
    this.g.position.set(this.x, 0, this.z); this.g.rotation.y = this.rumbo; const agacha = (1 - w) * .42 + corre * .07;
    this.c.position.y = .98 - agacha + bob + s * .25; this.c.rotation.x = Math.sin(this.fase) * .07 * corre - s * .35; this.c.rotation.z = Math.sin(this.fase) * .035 * k;
    for (const p of this.patas) { const f = this.fase + p.f * (1 - corre) + corre * (p.at ? 2.6 + p.h.position.x : p.h.position.x), a = Math.sin(f) * (.42 + corre * .4) * k, q = Math.max(0, Math.cos(f)) * (.7 + corre * .6) * k, dob = agacha * 2.1, sg = p.at ? 1 : -1;
      p.h.rotation.x = -a + (p.at ? -.25 : .15) - sg * dob * .55 * 1 - s * .9 * (p.at ? -.4 : 1); p.r.rotation.x = (p.at ? .5 : -.3) + q * (p.at ? .8 : 1) + sg * dob * 1.25; p.t.rotation.x = -(p.h.rotation.x + p.r.rotation.x) * .85; }
    this.cola.forEach((c, i) => { if (i) c.rotation.x = -.1 - .05 * w; c.rotation.z = Math.sin(t * 1.5 - i * .55) * .13 * w; });
    this.cab.rotation.x = (1 - w) * .45 + .05 - s * .3 + Math.sin(t * .9) * .03 * w; this.cab.rotation.y = this.estado === 'patrulla' || this.estado === 'investiga' ? Math.sin(t * .8 + this.x) * .35 : 0;
    this.mand.rotation.x = (this.estado === 'caza' ? .32 : .06) + s * .5; this.piel.emissiveIntensity = .02 + .7 * w; this.ojo.color.setRGB(9 * w ** 3, 2.1 * w ** 3, .25 * w ** 3);
  }
  quita(scene) { scene.remove(this.g); }
}
