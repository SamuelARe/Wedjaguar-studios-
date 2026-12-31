// Bucle principal: jugador, ciclo de día y noche, interfaz y guardado.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as L from './laberinto.js';
import * as Mu from './mundo.js';
import { GLIFOS } from './texturas.js';
import { Balam, recursos } from './balam.js';
import * as S from './sonido.js';
import { Historia } from './historia.js';
import { cargar } from './persona.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const { N, T, ALTO, C, id, mundo, baldosa } = L, $ = i => document.getElementById(i);

const OCASO = 228, CIERRE = 283, DIA = 300, ALBA = 480, BORDE = (L.R1 - L.C + .5) * L.T - .6, LETRA = 'ABC';   // segundos: 5 min de día y 3 de noche
const hora = t => t < DIA ? t * 270 / DIA : 270 + (t - DIA) * 110 / (ALBA - DIA);      // pasa a la escala de las tablas de luz
const tactil = matchMedia('(pointer:coarse)').matches;
let ajuste = leer('balam-graficos') || 'auto', calidad = ajuste === 'auto' ? 'media' : ajuste, verFps = leer('balam-fps') === '1', sens = +(leer('balam-sens') || 1);
function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribir(k, v) { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } }

let ren; try { ren = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { $('carga').textContent = 'Este navegador no puede mostrar gráficos 3D. Activa la aceleración por hardware o prueba con otro.'; throw new Error('WebGL no disponible'); }
ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFShadowMap; ren.toneMapping = THREE.ACESFilmicToneMapping; $('vista').append(ren.domElement);
const cam = new THREE.PerspectiveCamera(72, 1, .06, 700); cam.rotation.order = 'YXZ';
let scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0, .012);
const ci = Mu.cielo(), sol = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x4a4030, 1);
sol.castShadow = true; Object.assign(sol.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 170 }); sol.shadow.bias = -.0004; sol.shadow.normalBias = .06;
const foco = new THREE.SpotLight(0xfff0d8, 0, 46, .56, .95, 1.3); foco.position.set(.22, -.18, -.62); foco.target.position.set(0, -.05, -10); foco.shadow.mapSize.set(1024, 1024); foco.shadow.bias = -.002; foco.shadow.camera.near = .4;
const linterna = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: .6, roughness: .45 }), a = new THREE.Mesh(new THREE.CylinderGeometry(.021, .021, .2, 16), m), b = new THREE.Mesh(new THREE.CylinderGeometry(.036, .024, .07, 16), m); a.rotation.x = b.rotation.x = -Math.PI / 2; b.position.z = -.13; linterna.add(a, b); }
cam.add(foco, foco.target, linterna);
const luces = [new THREE.PointLight(0xff2a14, 0, 30, 1.4)];  // una sola: ilumina la bengala más reciente
const pm = new THREE.PMREMGenerator(ren), eCielo = new THREE.Scene(), ci2 = Mu.cielo(); ci2.u = ci2.o.material.uniforms = ci.u; eCielo.add(ci2.o); ci2.o.material.uniforms = ci.u;
let envs = [], envI = -1; const ENV_T = [0, 12, 26, 45, 200, 212, 224, 236, 246, 256, 264, 272, 281, 290, 366, 373];
sol.shadow.autoUpdate = foco.shadow.autoUpdate = false; let sombraT = 0, nCuadro = 0; const sombraP = new THREE.Vector3(1e9, 0, 0);
{ const g = ren.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); $('sinGpu').hidden = !/swiftshader|llvmpipe|basic render|software/i.test(n); }
// Motas de polvo que flotan alrededor de la cámara
const motas = (() => { const n = 260, p = new Float32Array(n * 3).map(() => Math.random() * 16), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: Mu.tiempo, luz: { value: new THREE.Color() }, alto: { value: 500 } },
  vertexShader: 'uniform float t,alto;varying float a;void main(){vec3 p=position+vec3(sin(t*.3+position.y)*.5+t*.12,t*-.05,cos(t*.23+position.x)*.5);p=mod(p-cameraPosition,16.)-8.+cameraPosition;vec4 v=viewMatrix*vec4(p,1.);float d=-v.z;a=smoothstep(.4,1.5,d)*smoothstep(8.,4.,d);gl_PointSize=max(1.,alto*.009/max(d,.3));gl_Position=projectionMatrix*v;}',
  fragmentShader: 'uniform vec3 luz;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(luz,smoothstep(.5,.1,d)*a*.32);}' }); const o = new THREE.Points(g, m); o.frustumCulled = false; return o; })();
const viste = s => s.add(ci.o, sol, sol.target, hemi, cam, motas, ...luces);

const pase = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dano: { value: 0 }, miedo: { value: 0 }, sol: { value: new THREE.Vector3() }, tinte: { value: new THREE.Color() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,dano,miedo;uniform vec3 sol,tinte;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
  void main(){vec2 q=u-.5;float r=dot(q,q);vec2 o=q*r*(.012+miedo*.02);vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);
  if(sol.z>.01){vec2 p=u,s=(sol.xy-u)/16.*.8;p+=s*h(u*517.+t);float g=0.;for(int i=0;i<14;i++){vec3 k=texture2D(tDiffuse,p).rgb;g+=smoothstep(.62,.98,dot(k,vec3(.4,.45,.15)))*(1.-float(i)/14.);p+=s;}c=1.-(1.-min(c,1.))*(1.-min(tinte*vec3(1.,.8,.62)*g*.045*sol.z,.75));}
  float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.06-miedo*.35);c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.2,.8,l));c*=1.-r*(.75+miedo*.7);c=mix(c,vec3(.35,.01,0.),dano*smoothstep(.05,.45,r));
  c+=(h(u*971.+fract(t))-.5)*.035;gl_FragColor=vec4(c,1.);}` });
// Sombra de contacto: oscurece rincones y apoyos a partir de la profundidad
class Contacto extends Pass {
  constructor(n) { super(); this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, defines: { NM: n }, uniforms: { tDiffuse: { value: null }, tD: { value: null }, pi: { value: new THREE.Matrix4() }, esc: { value: 1 }, asp: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse,tD;uniform mat4 pi;uniform float esc,asp;vec3 P(vec2 q){vec4 v=pi*vec4(vec3(q,texture2D(tD,q).r)*2.-1.,1.);return v.xyz/v.w;}
    void main(){vec4 c=texture2D(tDiffuse,u);vec3 p=P(u);float d=-p.z;if(d<.7||d>45.){gl_FragColor=c;return;}vec3 n=normalize(cross(dFdx(p),dFdy(p)));float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,o=0.;
    for(int i=0;i<NM;i++){float k=(float(i)+.5)/float(NM),g=a+float(i)*2.4;vec2 q=u+vec2(cos(g)/asp,sin(g))*sqrt(k)*.62*esc/d;vec3 v=P(q)-p;float l=length(v);o+=max(0.,dot(v,n)/(l+.001)-.12)*smoothstep(1.3,.25,l);}
    float s=1.-clamp(o/float(NM)*2.1,0.,.78)*smoothstep(45.,20.,d);gl_FragColor=vec4(c.rgb*mix(vec3(s),vec3(1.),min(1.,dot(c.rgb,vec3(.33))*.25)),c.a);}` }); this.q = new FullScreenQuad(this.m); }
  render(r, w, l) { const u = this.m.uniforms; u.tDiffuse.value = l.texture; u.tD.value = l.depthTexture; u.pi.value.copy(cam.projectionMatrixInverse); u.asp.value = cam.aspect; u.esc.value = cam.projectionMatrix.elements[5] * .5; r.setRenderTarget(this.renderToScreen ? null : w); this.q.render(r); }
  dispose() { this.m.dispose(); this.q.dispose(); }
}
let comp, bloom, contacto, escala = 1; const nivel = () => ({ baja: 0, media: 1, alta: 2 })[calidad];
function mide() { const w = innerWidth, h = innerHeight, q = nivel(); cam.aspect = w / h; cam.updateProjectionMatrix(); ren.setPixelRatio(Math.min(devicePixelRatio, [1, 1.4, 2][q]) * escala); ren.setSize(w, h); comp.setPixelRatio(ren.getPixelRatio()); comp.setSize(w, h); motas.material.uniforms.alto.value = h * ren.getPixelRatio(); }
function ajusta() {                                  // rehace la cadena de imagen al cambiar de calidad o de escena
  const q = nivel(); comp?.dispose(); bloom?.dispose(); contacto?.dispose(); comp = new EffectComposer(ren, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: [0, 2, 4][q], ...(q > 1 ? { depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) } : {}) }));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .5, 1.05); comp.addPass(new RenderPass(scene, cam)); contacto = null; if (q > 1) comp.addPass(contacto = new Contacto(12)); if (q) comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(pase); mide();
  const m = [1024, 2048, 3072][q]; if (sol.shadow.mapSize.x !== m) { sol.shadow.mapSize.set(m, m); sol.shadow.map?.dispose(); sol.shadow.map = null; } sombraP.x = 1e9; motas.visible = q > 0;
  if (W) { W.hierba.dens = [.4, .75, 1][q]; vistoK = -1; }
}
let vistoK = -1, vistoT = 0;
function ojo(dt) {                                   // recalcula qué baldosas se ven al cambiar de baldosa
  const k = baldosa(cam.position.x) + baldosa(cam.position.z) * 100; vistoT -= dt; if (k !== vistoK || (moviendo && vistoT <= 0)) { vistoK = k; vistoT = .35; W.mirar(cam.position.x, cam.position.z); }
  for (const o of objetos) o.m.visible = W.seVe(o.x, o.z); nCuadro++; sombraT -= dt;
  if (sol.intensity > .02 && (sombraP.distanceToSquared(sol.target.position) > .1 || sombraT <= 0 || (temblor > .05 && nCuadro % 3 === 0) || (noche() && nCuadro % 4 === 0))) { sol.shadow.needsUpdate = true; sombraP.copy(sol.target.position); sombraT = .5; }
  if (foco.intensity > 0 && nivel() > 0 && nCuadro % 2 === 0) foco.shadow.needsUpdate = true;
}
addEventListener('resize', () => comp && mide());

// ---------- estado ----------
let W, modo = 'carga', balams = [], objetos = [], bengalas = [], reloj = 0, dia = 1, objK = 0, moviendo = false, temblor = 0, dano = 0, miedo = 0, rapido = 0, quinta = false, sellada = true, epi = false, intentos = 0, intro = null;
const J = { x: 0, z: 6, y: 0, vy: 0, yaw: 0, pit: 0, alt: 1.68, paso: 0, vida: 100, aguante: 100, pila: 100, hambre: 100, luz: false, agachado: false, ruido: 0, oculto: false, fijo: null, inv: { botiquin: 1, pila: 1, bengala: 2, comida: 0 }, halladas: [], mapas: [new Set(), new Set(), new Set()], corre: false, cansado: false };
const tecla = {}, tac = { x: 0, y: 0, corre: false };
const instante = () => ({ v: 2, semilla: W.semilla, dia, vida: J.vida, hambre: J.hambre, fase: 0, inv: { ...J.inv }, halladas: [...J.halladas], mapas: J.mapas.map(m => [...m]) });
let guardado = null;
const guarda = () => { guardado = instante(); escribir('balam-partida', JSON.stringify(guardado)); };
function lee(d) { if (d?.v === 1) d = { ...d, v: 2, mapas: [[], [], []] };     // el plano cambió: lo dibujado antes ya no sirve
  return d && d.v === 2 && Number.isFinite(d.semilla) && Array.isArray(d.halladas) && Array.isArray(d.mapas) && d.mapas.length === 3 && d.inv ? d : null; }

const patronDia = d => (d - 1) % 3, noche = () => reloj >= DIA, aSalvo = () => L.enRefugio(baldosa(J.x), baldosa(J.z));
function bloq(x, z) {
  if (x < 0 || z < 0 || x >= N || z >= N) return true; if (L.enRefugio(x, z) || (x % 2 && z % 2)) return false;
  for (const p of [...W.puertas, W.salida]) if (p.x === x && p.z === z) return p.ab < .25;
  return W.alt[id(x, z)] > -ALTO;
}
function choca(x, z, r) {
  const aabb = (cx, cz, hx, hz) => { const dx = x - cx, dz = z - cz, px = hx + r - Math.abs(dx), pz = hz + r - Math.abs(dz); if (px <= 0 || pz <= 0) return;
    const ex = Math.abs(dx) - hx, ez = Math.abs(dz) - hz; if (ex > 0 && ez > 0) { const d = Math.hypot(ex, ez); if (d < r) { x += Math.sign(dx) * ex / d * (r - d); z += Math.sign(dz) * ez / d * (r - d); } return; } if (px < pz) x += Math.sign(dx || 1) * px; else z += Math.sign(dz || 1) * pz; };
  for (let k = 0; k < 2; k++) { const tx = baldosa(x), tz = baldosa(z);
    for (let b = tz - 1; b <= tz + 1; b++) for (let a = tx - 1; a <= tx + 1; a++) { if (a < 0 || b < 0 || a >= N || b >= N) { if (!(W.salida.ab > .5)) aabb(mundo(a), mundo(b), T / 2, T / 2); continue; } if (!L.enRefugio(a, b) && !(a % 2 && b % 2) && W.alt[id(a, b)] > -ALTO && !esPaso(a, b)) aabb(mundo(a), mundo(b), T / 2 + .2, T / 2 + .2); }
    for (const p of [...W.puertas, W.salida]) { const cx = mundo(p.x), cz = mundo(p.z); if (Math.abs(x - cx) > 5 || Math.abs(z - cz) > 5) continue; const h = T / 2, g = p.ab * h * .98, w = (h - g) / 2 + .02; for (const s of [-1, 1]) p.eje === 'x' ? aabb(cx + s * (g + w), cz, w, .95) : aabb(cx, cz + s * (g + w), .95, w); }
    for (const [a, b, hx, hz] of W.cajas) if (Math.abs(a - x) < 5 && Math.abs(b - z) < 5) aabb(a, b, hx, hz);
    for (const [a, b, q] of W.obst) { const dx = x - a, dz = z - b, d = Math.hypot(dx, dz) || 1, m = q + r; if (d < m) { x = a + dx / d * m; z = b + dz / d * m; } } }
  return [x, z];
}
const esPaso = (x, z) => [...W.puertas, W.salida].some(p => p.x === x && p.z === z);

// ---------- cielo y luz ----------
const col = (r, g, b) => new THREE.Color(r, g, b);
const CL = [ // tiempo, cénit, horizonte, luz, intensidad, ambiente, niebla
  [0, col(.13, .24, .46), col(.8, .5, .33), col(1, .6, .34), 2.6, 1.0, .013], [45, col(.09, .24, .56), col(.6, .69, .78), col(1, .92, .78), 5, 1.35, .0095],
  [185, col(.09, .24, .56), col(.62, .68, .74), col(1, .9, .74), 5, 1.35, .0095], [235, col(.1, .15, .36), col(1, .44, .17), col(1, .46, .17), 4.4, .95, .013],
  [268, col(.03, .045, .13), col(.3, .13, .11), col(1, .3, .1), 0, .4, .02], [288, col(.006, .011, .03), col(.026, .038, .066), col(.5, .66, 1), .85, .24, .026],
  [362, col(.006, .011, .03), col(.026, .038, .066), col(.5, .66, 1), .85, .24, .026], [380, col(.07, .12, .26), col(.45, .27, .2), col(.8, .6, .5), 0, .6, .017]];
const dir = new THREE.Vector3(), pv = new THREE.Vector3(), pv2 = new THREE.Vector3();
function luz(dt, h = hora(reloj)) {
  let i = 0; while (i < CL.length - 2 && h >= CL[i + 1][0]) i++; const a = CL[i], b = CL[i + 1], k = THREE.MathUtils.smoothstep(h, a[0], b[0]), u = ci.u, mz = j => a[j] + (b[j] - a[j]) * k;
  u.cen.value.lerpColors(a[1], b[1], k); u.hor.value.lerpColors(a[2], b[2], k); sol.color.lerpColors(a[3], b[3], k); sol.intensity = mz(4); u.cs.value.copy(sol.color).multiplyScalar(sol.intensity * .3);
  const n = h > 268; u.noche.value = n ? THREE.MathUtils.smoothstep(h, 268, 290) * (1 - THREE.MathUtils.smoothstep(h, 362, 380)) : 0;
  const p = h / 270, el = n ? .95 : p < .4 ? .42 + p * 1.6 : 1.06 - (p - .4) * 1.72, az = n ? 1 : .9 + p * 2.7; dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)); u.sol.value.copy(dir);
  sol.target.position.set(Math.round(cam.position.x / 6) * 6, 0, Math.round(cam.position.z / 6) * 6); sol.position.copy(sol.target.position).addScaledVector(dir, 85); ci.o.position.copy(cam.position);
  hemi.color.copy(u.hor.value).lerp(u.cen.value, .35); hemi.intensity = mz(5) * 2.5; scene.fog.color.copy(u.hor.value).lerp(u.cen.value, .3).multiplyScalar(.72); scene.fog.density = mz(6);
  W.fuego.intensity = (20 + 60 * u.noche.value) * (.85 + .15 * Math.sin(Mu.tiempo.value * 11) * Math.sin(Mu.tiempo.value * 7.3)); W.fuego.position.x = Math.sin(Mu.tiempo.value * 9) * .05;
  if (envs.length) { let e = ENV_T.length - 1; while (e && h < ENV_T[e]) e--; if (e !== envI) { envI = e; scene.environment = envs[e].texture; } const hondo = epi ? .55 : Math.max(.12, 1 + Math.min(0, J.y) / 7); scene.environmentIntensity = hondo; hemi.intensity *= hondo; if (epi) sol.intensity = 0; }
  const v = pv.copy(dir).multiplyScalar(100).add(cam.position).project(cam), f = pv2.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(dir); pase.uniforms.sol.value.set(v.x * .5 + .5, v.y * .5 + .5, nivel() && !n ? Math.max(0, f - .25) * 1.3 * Math.min(1, sol.intensity / 2) : 0); pase.uniforms.tinte.value.copy(sol.color);
  motas.material.uniforms.luz.value.copy(sol.color).multiplyScalar(n ? .12 : .75);
}

// ---------- muros y puertas ----------
const demora = new Float32Array(N * N);
function cambia(k) { objK = k; moviendo = true; for (const [x, z] of W.ranuras) demora[id(x, z)] = Math.random() * 5; S.portazo(); }
function muros(dt) {
  let tem = 0;
  if (moviendo) { let faltan = 0; const s = W.pat[objK];
    for (const [x, z] of W.ranuras) { const i = id(x, z), sube = s[i], fin = sube ? 0 : -ALTO - 1; if (W.alt[i] === fin) continue; faltan++; if ((demora[i] -= dt) > 0) continue;
      const cerca = (a, r) => Math.max(Math.abs(a.x - mundo(x)), Math.abs(a.z - mundo(z))) < T / 2 + r;
      if (sube && W.alt[i] <= -ALTO && (cerca(J, .8) || balams.some(b => cerca(b, 1.6)))) continue;
      W.alt[i] = sube ? Math.min(0, W.alt[i] + dt * 1.9) : Math.max(fin, W.alt[i] - dt * 1.9); const d = Math.hypot(J.x - mundo(x), J.z - mundo(z)); tem = Math.max(tem, .22, 1 - d / 26); }
    W.subir(); if (!faltan) { moviendo = false; W.k = objK; S.portazo(); } }
  for (const i of W.extra) if (W.alt[i] > -ALTO - 1) { W.alt[i] = Math.max(-ALTO - 1, W.alt[i] - dt * 2.2); tem = Math.max(tem, .7); W.subir(); if (W.alt[i] <= -ALTO) vistoK = -1; }
  const meta = quinta ? 1 : dia === 5 ? 0 : reloj < CIERRE ? 1 : H.puertaMin; for (const p of W.puertas) if (p.ab !== meta) { const v = dt / 13; p.ab = p.ab < meta ? Math.min(meta, p.ab + v * 2) : Math.max(meta, p.ab - v); p.mueve(); const d = Math.hypot(J.x - mundo(p.x), J.z - mundo(p.z)); tem = Math.max(tem, .25, .9 - d / 45); if (!p.ab) S.portazo();
    if (!meta && p.ab < .24 && baldosa(J.x) === p.x && baldosa(J.z) === p.z) { p.eje === 'x' ? J.z += Math.sign(J.z - mundo(p.z) || 1) * dt * 6 : J.x += Math.sign(J.x - mundo(p.x) || 1) * dt * 6; } }
  if (W.salida.abre && W.salida.ab < 1) { W.salida.ab = Math.min(1, W.salida.ab + dt / 7); W.salida.mueve(); W.luzF.visible = true; tem = Math.max(tem, .8); }
  temblor += (tem - temblor) * Math.min(1, dt * 3);
}

// ---------- partida ----------
const quitaObj = () => { objetos.forEach(o => scene.remove(o.m)); objetos = []; };
function reparte() {
  quitaObj(); const r = L.azar(W.semilla + dia * 31), us = new Set();
  for (let i = 0; i < 16; i++) { const c = W.celdas[r() * W.celdas.length | 0], k = id(...c); if (us.has(k)) continue; us.add(k); const tipo = ['comida', 'botiquin', 'pila', 'bengala'][i % 4], m = Mu.objeto(tipo), x = mundo(c[0]) + (r() < .5 ? -1.7 : 1.7), z = mundo(c[1]) + (r() < .5 ? -1.7 : 1.7); m.position.set(x, .02, z); m.rotation.y = r() * 6; scene.add(m); objetos.push({ tipo, m, x, z }); }
  balams.forEach(b => b.quita(scene)); balams = []; const lejos = W.celdas.filter(([x, z]) => Math.hypot(x - C, z - C) > 10 && !W.lug.estelas.some(e => e[0] === x && e[1] === z)), n = Math.min(5, 1 + dia);
  for (let i = 0; i < n; i++) { const c = lejos[(i + r()) / n * lejos.length | 0]; balams.push(new Balam(scene, mundo(c[0]), mundo(c[1]))); }
}
function comienza(d) {                               // d: partida guardada, o null para empezar de cero
  dia = Math.min(5, d?.dia || 1); quinta = epi = false; sellada = true; rapido = 0; W.extra.clear(); W.taller.visible = false; W.noria.pon(0, 0); rastro.length = 0; elecc?.(-1); intro = null; scene.remove(soga); Object.assign(J, { x: 0, z: 7, y: 0, vy: 0, yaw: 0, pit: 0, vida: d?.vida ?? 100, aguante: 100, pila: 100, hambre: d?.hambre ?? 80, fijo: null, tirar: false, luz: false, agachado: false, cansado: false, inv: { botiquin: 1, pila: 1, bengala: 2, comida: 0, ...d?.inv }, halladas: [...(d?.halladas || [])], mapas: (d?.mapas || [[], [], []]).map(m => new Set(m)) });
  reloj = d?.fase ? OCASO : 0; objK = patronDia(dia); moviendo = false; W.poner(objK); vistoK = -1; W.puertas.forEach(p => { p.ab = dia === 5 ? 0 : 1; p.mueve(); }); W.salida.abre = false; W.salida.ab = 0; W.salida.mueve(); W.luzF.visible = false; W.estelas.forEach(e => e.ver(J.halladas.includes(e.i)));
  bengalas.forEach(b => scene.remove(b.m)); bengalas = []; dano = 0; reparte(); if (!d?.fase) guarda(); ui(); H.inicia(dia, d?.fase || 0); if (d) dice(`Día ${dia} de 5`, 4);
}
function amanece(dormido) {
  dia++; reloj = 0; const k = patronDia(dia); if (W.k !== k || moviendo) { objK = k; moviendo = false; W.poner(k); } if (dormido) W.puertas.forEach(p => { p.ab = 1; p.mueve(); });
  J.vida = Math.min(100, J.vida + (dormido ? 45 : 20)); J.pila = 100; const ya = J.mapas[k].size > 90; if (dormido || aSalvo()) reparte(); else balams.forEach(b => b.camino = []); if (dia === 5) W.puertas.forEach(p => { p.ab = 0; p.mueve(); }); intentos = 0; guarda(); H.inicia(dia, 0);
  dice(`Día ${dia} de 5. ${ya ? 'Los muros volvieron a una forma que ya dibujaste: abre el mapa.' : 'Los muros cambiaron de forma. Las estelas siguen en el mismo sitio.'}`, 6);
}
function telon(txt, f) { $('telon').textContent = txt; $('telon').classList.add('on'); modo = 'telon'; setTimeout(() => { f(); modo = 'juego'; $('telon').classList.remove('on'); }, 1500); }
function muerde() { if (epi || J.fijo) return; J.vida -= quinta ? 26 : 34; dano = 1; S.herida(); J.pit += .12; if (J.vida <= 0) { J.vida = 0; modo = 'muerto'; intentos++; H.reinicia(); suelta(); $('muerteTxt').textContent = J.caido ? 'El hambre te venció. Come antes de salir.' : quinta ? 'El Balam te alcanzó en la quinta noche. Volverás justo antes de los cinco toques.' : `El Balam te alcanzó en la noche ${dia}. Llevabas ${J.halladas.length} de 4 estelas.`; muestra('muerte'); } }
function gana() {                                    // epílogo en la sala del reloj
  if (epi) return; const van = H.salvadosK = [...H.siguen]; S.portazo(); telon('Al otro lado de la puerta', () => { epi = true; quinta = false; H.reinicia(); balams.forEach(b => b.quita(scene)); balams = []; temblor = miedo = 0; W.taller.visible = true; J.luz = J.agachado = false; J.vx = J.vz = 0; Object.assign(J, { x: 0, z: 609, yaw: 0, pit: .06 }); rastro.length = 0;
    const t = H.tok + 1; H.epilogo().then(() => { if (!epi || H.tok !== t) return; modo = 'fin'; suelta(); $('finTxt').textContent = `Detuviste el reloj con ${van.length} de 4 compañeros a tu lado y ${J.mapas.reduce((a, m) => a + m.size, 0)} tramos dibujados en tu mapa.${van.length < 4 ? ' Alguien se quedó esperando: puedes volver a intentarlo.' : ' No dejaste a nadie atrás.'}`; try { localStorage.removeItem('balam-partida'); } catch { /* nada */ } guardado = null; muestra('fin'); }); });
}

let blanco = null;
function buscaAccion() {
  blanco = null; if (J.tirar) { blanco = { txt: '¡Tira de la cuerda!', f: () => { J.tirar++; S.clic(); } }; return; } if (J.fijo) return; let mejor = 2.6; const mira = (x, z, r, txt, f) => { const dx = x - J.x, dz = z - J.z, d = Math.hypot(dx, dz); if (d > r || d >= mejor) return; if (d > .9 && (-dx * Math.sin(J.yaw) - dz * Math.cos(J.yaw)) / d < .35) return; mejor = d; blanco = { txt, f }; };
  for (const o of H.acciones()) { const antes = mejor; if (o.extra) mejor -= o.extra; mira(o.x, o.z, o.r, o.txt, o.f); if (mejor === antes - (o.extra || 0)) mejor = antes; }
  if (epi) return;
  for (const o of objetos) mira(o.x, o.z, 2, { comida: 'Recoger fruta', botiquin: 'Recoger botiquín', pila: 'Recoger pila', bengala: 'Recoger bengala' }[o.tipo], () => { J.inv[o.tipo]++; dice(tactil ? { comida: 'Fruta: aparecerá el botón Comer cuando tengas hambre.', botiquin: 'Botiquín: aparecerá el botón Curarme cuando estés herido.', pila: 'Pila: aparecerá un botón cuando la linterna esté baja.', bengala: 'Bengala: lánzala de noche para espantar al Balam.' }[o.tipo] : { comida: 'Fruta: pulsa T para comerla.', botiquin: 'Botiquín: pulsa Q para curarte.', pila: 'Pila: pulsa R para recargar la linterna.', bengala: 'Bengala: pulsa G para espantar al Balam.' }[o.tipo], 5); scene.remove(o.m); objetos.splice(objetos.indexOf(o), 1); S.recoge(); ui(); });
  for (const e of W.estelas) if (!J.halladas.includes(e.i)) mira(e.x, e.z, 2.4, 'Calcar el glifo', () => { J.halladas.push(e.i); e.ver(true); S.estela(); ui(); const n = J.halladas.length; dice(n < 4 ? `${GLIFOS[e.glifo][0]}, posición ${e.orden + 1}. ${n} de 4.` : 'Tienes la clave completa. La sala del reloj ya está en tu mapa.', 6); });
  { const tarde = reloj >= OCASO, duerme = tarde && H.dormir, desc = !tarde && H.descanso; mira(W.hamaca[0], W.hamaca[1], 2.2, duerme ? 'Dormir hasta el amanecer' : desc ? 'Descansar hasta el atardecer' : 'Hamaca: aún no es hora de dormir', () => { if (duerme && dia < 5) telon('Las paredes se mueven mientras duermes', () => amanece(true)); else if (desc) telon('Descansas unas horas', () => { reloj = OCASO - .05; }); }); }
  if (!W.salida.abre) mira(W.panel[0], W.panel[1], 2.4, sellada ? 'Cerrada hasta el quinto toque' : 'Examinar la cerradura', () => { if (!sellada) abrePanel(); else S.error(); });
}
function lanza() {
  if (!J.inv.bengala) return dice('No te quedan bengalas.', 2); J.inv.bengala--; const m = Mu.objeto('bengala'), b = { m, x: J.x, y: J.alt, z: J.z, vx: -Math.sin(J.yaw) * 11, vz: -Math.cos(J.yaw) * 11, vy: 3 + J.pit * 7, t: 15 };
  const l = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({ color: col(14, 2.4, 1.2) })); l.position.set(.22, .12, 0); m.add(l); scene.add(m); bengalas.push(b); if (bengalas.length > 2) scene.remove(bengalas.shift().m); S.bengala(); ui();
}
function usa(t) {
  if (t === 'luz') { if (J.pila <= 0) return dice('La linterna no tiene pila.', 2); J.luz = !J.luz; S.clic(); }
  else if (t === 'bengala') lanza();
  else if (t === 'botiquin') { if (!J.inv.botiquin || J.vida >= 100) return dice(J.vida >= 100 ? 'No estás herido.' : 'No te quedan botiquines.', 2); J.inv.botiquin--; J.vida = Math.min(100, J.vida + 50); S.recoge(); ui(); }
  else if (t === 'pila') { if (!J.inv.pila) return dice('No te quedan pilas.', 2); J.inv.pila--; J.pila = 100; S.clic(); ui(); }
  else if (t === 'comida') { if (!J.inv.comida || J.hambre > 95) return dice(J.inv.comida ? 'No tienes hambre.' : 'No llevas comida. Hay guiso en la olla.', 2); J.inv.comida--; J.hambre = Math.min(100, J.hambre + 45); J.vida = Math.min(100, J.vida + 6); J.comio = true; S.recoge(); ui(); }
  else if (t === 'accion') { if (!J.tirar && H.sigue()) return; blanco?.f(); } else if (t === 'agacha') J.agachado = !J.agachado;
  else if (t === 'mapa') { vioMapa = true; modo = 'mapa'; for (const k in tecla) tecla[k] = false; if (!epi) anota(); dibujaMapa(); muestra('mapa'); } else if (t === 'corre') tac.corre = !tac.corre;
  document.querySelectorAll('#tactil button').forEach(b => b.classList.toggle('on', (b.dataset.u === 'corre' && tac.corre) || (b.dataset.u === 'agacha' && J.agachado) || (b.dataset.u === 'luz' && J.luz)));
}

let avisoT = 0; const rastro = [];
function jugador(dt) {
  if (J.fijo) { const f = J.fijo; Object.assign(J, { x: f.x, z: f.z, y: f.y || 0, vx: 0, vz: 0, ruido: 0, corre: false, oculto: false }); J.alt += ((f.alt ?? 1.68) - J.alt) * Math.min(1, dt * (f.v || 6)); if (f.pit !== undefined) J.pit += (f.pit - J.pit) * Math.min(1, dt * 7); if (f.yaw !== undefined) { const q = f.yaw - J.yaw; J.yaw += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 5); }
    const tb = Math.max(temblor, f.temblor || 0) * .02; cam.position.set(J.x + (f.dx || 0), J.y + J.alt + (Math.random() - .5) * tb, J.z); cam.rotation.set(J.pit, J.yaw, f.ladea || 0); foco.intensity = J.luz ? 150 : 0; linterna.visible = false; return; }
  J.hambre = Math.max(0, J.hambre - dt * (J.corre ? .26 : .13) * (epi || H.tope < 30 ? 0 : 1)); if (!J.hambre && (J.vida -= dt * .5) <= 0) { J.vida = .1; J.caido = true; muerde(); J.caido = false; return; }
  let fx = (tecla.KeyD || tecla.ArrowRight ? 1 : 0) - (tecla.KeyA || tecla.ArrowLeft ? 1 : 0) + tac.x, fz = (tecla.KeyW || tecla.ArrowUp ? 1 : 0) - (tecla.KeyS || tecla.ArrowDown ? 1 : 0) + tac.y; const m = Math.hypot(fx, fz); if (m > 1) { fx /= m; fz /= m; }
  const mv = m > .1; if (J.aguante <= 0) J.cansado = true; if (J.aguante > 28) J.cansado = false; J.corre = mv && fz > .2 && (tecla.ShiftLeft || tecla.ShiftRight || tac.corre) && !J.cansado && !J.agachado;
  J.aguante = Math.max(0, Math.min(J.hambre < 20 ? 50 : 100, J.aguante + dt * (J.corre ? -11 : mv ? 11 : 20))); const v = J.agachado ? 1.7 : J.corre ? 6.7 : 3.7, s = Math.sin(J.yaw), c = Math.cos(J.yaw), k = Math.min(1, dt * 10);
  J.vx = (J.vx || 0) + ((fx * c - fz * s) * v - (J.vx || 0)) * k; J.vz = (J.vz || 0) + ((-fx * s - fz * c) * v - (J.vz || 0)) * k; const ax = J.x, az = J.z;
  let [x, z] = choca(J.x + J.vx * dt, J.z + J.vz * dt, .42); for (const b of balams) if (b.estado === 'dormido') { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1; if (d < 1.15) { x = b.x + dx / d * 1.15; z = b.z + dz / d * 1.15; } } if (epi) { x = Math.max(-7, Math.min(7, x)); z = Math.max(588.6, Math.min(611.5, z)); if (z < 592.9 && Math.abs(x) < 2.1) z = Math.max(z, 592.9); if (z < 592.9) x = Math.max(-7, Math.min(7, x)); }
  else if (H.encerrado && L.enRefugio(baldosa(ax), baldosa(az)) && Math.max(Math.abs(x), Math.abs(z)) > BORDE) { x = Math.max(-BORDE, Math.min(BORDE, x)); z = Math.max(-BORDE, Math.min(BORDE, z)); if (Mu.tiempo.value > avisoT) { avisoT = Mu.tiempo.value + 8; dice('Todavía no puedes salir del Refugio.', 3); } }
  J.x = x; J.z = z; const ur = rastro[rastro.length - 1]; if (!ur || Math.hypot(ur[0] - x, ur[1] - z) > .8) { rastro.push([x, z]); if (rastro.length > 60) { rastro.shift(); for (const p of Object.values(H.per)) if (p.idx) p.idx--; } }
  const real = Math.hypot(J.x - ax, J.z - az); if (tecla.Space && J.y <= 0 && !J.agachado) J.vy = 3.6; J.vy -= 11 * dt; J.y = Math.max(0, J.y + J.vy * dt); if (!J.y) J.vy = Math.max(0, J.vy);
  const f0 = Math.floor(J.paso); J.paso += J.y ? 0 : real / (J.corre ? 1.25 : .85); if (Math.floor(J.paso) !== f0) S.paso(J.agachado ? .05 : J.corre ? .4 : .17, aSalvo() && Math.min(Math.abs(J.x), Math.abs(J.z)) > 2);
  J.ruido = real / dt < .4 ? 0 : J.agachado ? 2.5 : J.corre ? 22 : 9; J.oculto = J.agachado && W.escondites.some(e => Math.hypot(e[0] - J.x, e[1] - J.z) < 1.5);
  J.alt += ((J.agachado ? .92 : 1.68) - J.alt) * Math.min(1, dt * 9); const am = Math.min(1, real / dt / 4) * (J.corre ? .055 : .028), tb = temblor * .022;
  cam.position.set(J.x + Math.cos(J.paso * Math.PI) * am * .5 * c, J.alt + J.y - Math.abs(Math.sin(J.paso * Math.PI)) * am + (Math.random() - .5) * tb, J.z - Math.cos(J.paso * Math.PI) * am * .5 * s); cam.rotation.set(J.pit + (Math.random() - .5) * tb * .5, J.yaw, Math.cos(J.paso * Math.PI) * am * .12);
  const fv = 72 + (J.corre ? 6 : 0); if (Math.abs(cam.fov - fv) > .1) { cam.fov += (fv - cam.fov) * Math.min(1, dt * 6); cam.updateProjectionMatrix(); }
  if (J.luz) { J.pila = Math.max(0, J.pila - dt * .85); if (!J.pila) { J.luz = false; S.clic(); dice('La linterna se apagó.', 3); } } const par = J.pila < 12 && Math.random() < .08 ? .25 : 1; foco.intensity = J.luz ? 150 * par : 0; linterna.visible = J.luz; linterna.position.set(.24 + Math.cos(J.paso * Math.PI) * am * .3, -.21 - Math.abs(Math.sin(J.paso * Math.PI)) * am * .4, -.42);
  if (!epi) anota();
}
function anota() {                                   // marca en el mapa lo que se alcanza a ver
  const x = baldosa(J.x), z = baldosa(J.z); const m = J.mapas[W.k]; if (!m.has(id(C, C))) for (let q = L.R0 - 1; q <= L.R1 + 1; q++) for (let p = L.R0 - 1; p <= L.R1 + 1; p++) m.add(id(p, q)); if (moviendo || x < 0 || z < 0 || x >= N || z >= N) return; let fr = [[x, z]]; const v = new Set([id(x, z)]);
  for (let k = 0; k < 4; k++) { const sg = []; for (const [a, b] of fr) for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const i = a + p, j = b + q; if (i < 0 || j < 0 || i >= N || j >= N) continue; m.add(id(i, j)); if (!p !== !q && !v.has(id(i, j)) && !bloq(i, j)) { v.add(id(i, j)); sg.push([i, j]); } } fr = sg; }
}
let giro = 1;
function cosas(dt) {
  luces.forEach(l => l.intensity = 0);
  bengalas = bengalas.filter((b, i) => { b.t -= dt; if (b.t <= 0) { scene.remove(b.m); return false; } b.vy -= 11 * dt; const px = b.x + b.vx * dt, pz = b.z + b.vz * dt, [x, z] = choca(px, pz, .12); if (Math.abs(x - px) > .001) b.vx *= -.4; if (Math.abs(z - pz) > .001) b.vz *= -.4; b.x = x; b.z = z; b.y += b.vy * dt; if (b.y < .05) { b.y = .05; b.vy = Math.abs(b.vy) > 1 ? -b.vy * .35 : 0; b.vx *= .5; b.vz *= .5; }
    b.m.position.set(b.x, b.y, b.z); b.m.rotation.y += b.vx * dt; const l = luces[0]; if (i === bengalas.length - 1) { l.position.set(b.x, b.y + .5, b.z); l.intensity = Math.min(1, b.t / 2) * (55 + Math.random() * 25); } return true; });
  W.anillo.rotation.z += dt * .4; W.antorchas.forEach((f, i) => { f.visible = W.verRef && !f.apagada && reloj > OCASO - 30; f.scale.setScalar(.9 + .16 * Math.sin(Mu.tiempo.value * 13 + i * 2)); }); W.campana.rotation.z *= Math.exp(-dt * 1.5); W.matFarol.color.setRGB(...(reloj > OCASO - 20 ? [2.7, 1.45, .5] : [.55, .42, .25]));
  if (W.verRef) for (const g of W.gallinas) { g.t -= dt; if (g.t <= 0) { g.t = 1 + Math.random() * 3; g.v = Math.random() < .5 ? .7 : 0; g.a += (Math.random() - .5) * 3; } const p = g.o.position; if (Math.hypot(p.x + 17, p.z + 17) > 7) g.a = Math.atan2(-17 - p.x, -17 - p.z); if (Math.hypot(J.x - p.x, J.z - p.z) < 1.8) { g.v = 2.4; g.t = .6; g.a = Math.atan2(p.x - J.x, p.z - J.z); } if (g.v) { const [x, z] = choca(p.x + Math.sin(g.a) * g.v * dt, p.z + Math.cos(g.a) * g.v * dt, .2); p.x = x; p.z = z; } g.o.rotation.y = g.a; g.o.rotation.x = g.v ? 0 : Math.max(0, Math.sin(Mu.tiempo.value * 6 + g.a)) * .5; p.y = g.v ? Math.abs(Math.sin(Mu.tiempo.value * 14)) * .03 : 0; }
  if (J.y < -.2) { const l = luces[0]; l.position.set(-6, J.y + 1.6, -9); l.color.setRGB(1, .55, .2); l.intensity = 26 + Math.random() * 3; } else if (epi) { const l = luces[0]; l.position.set(0, 5, 602); l.color.setRGB(1, .62, .3); l.intensity = 190; giro += ((H.frena ? 0 : 1) - giro) * Math.min(1, dt * .8); W.engranes.forEach(o => o.rotation.z += o.userData.v * dt * giro * 1.6); W.agujas[0].rotation.z -= dt * .5 * giro; W.agujas[1].rotation.z -= dt * .04 * giro; } else luces[0].color.setRGB(1, .16, .08);
}

function reglas(dt) {
  const a = reloj; if (rapido) { reloj = Math.min(rapido, reloj + dt * 45); if (reloj >= rapido) rapido = 0; } else if (reloj < H.tope && !epi) reloj = Math.min(H.tope, reloj + dt); const cruza = t => a < t && reloj >= t; if (epi) return;
  if (cruza(OCASO)) { S.cuerno(); if (!aSalvo()) dice('Cae la tarde. Vuelve al Refugio.', 6); }
  if (cruza(CIERRE) && dia < 5) { S.cuerno(); dice(aSalvo() ? 'Las puertas se están cerrando.' : '¡Las puertas se están cerrando! Corre.', 6); }
  if (cruza(DIA) && !aSalvo()) dice('Quedaste afuera. Agáchate, escóndete en la maleza y no hagas ruido.', 8);
  if (dia < 5) { if (cruza(DIA + 7)) cambia(patronDia(dia + 1)); if (cruza(ALBA)) return amanece(false); }
  const m = { bloq, choca, bengalas, noche: noche(), celdas: quinta ? celdas5 : W.celdas, nivel: quinta ? 2 : dia, muerde, seVe: (x, z) => W.seVe(x, z), pan: (x, z) => { const dx = x - J.x, dz = z - J.z, d = Math.hypot(dx, dz) || 1; return Math.max(-1, Math.min(1, (dx * Math.cos(J.yaw) - dz * Math.sin(J.yaw)) / d)); } }, salvo = aSalvo() && noche() && !quinta, j = { x: J.x, z: J.z, ruido: J.ruido, oculto: J.oculto, luz: J.luz, agachado: J.agachado, aSalvo: salvo };
  let mi = 0; for (const b of balams) { b.paso(dt, j, m); if (modo !== 'juego') return; const d = Math.hypot(b.x - J.x, b.z - J.z); if (b.estado !== 'dormido' && !salvo) mi = Math.max(mi, (b.estado === 'caza' ? 1 : .55) * Math.max(0, 1 - d / 32)); }
  miedo += (mi - miedo) * Math.min(1, dt * 2); const [sx, sz, , nx, nz] = W.lug.salida; if (W.salida.abre && (J.x - mundo(sx)) * nx + (J.z - mundo(sz)) * nz > 1.2) gana();
}

// ---------- interfaz ----------
let decir = 0; function dice(t, s = 4) { $('voz').textContent = t; $('voz').classList.add('on'); clearTimeout(decir); decir = setTimeout(() => $('voz').classList.remove('on'), s * 1000); }
function ui() { for (const k of ['comida', 'botiquin', 'pila', 'bengala']) $('n-' + k).textContent = J.inv[k]; }
function hud() {
  $('b-vida').style.width = J.vida + '%'; $('b-aguante').style.width = J.aguante + '%'; $('b-pila').style.width = J.pila + '%'; $('b-hambre').style.width = J.hambre + '%'; $('reloj').hidden = epi || J.y < -.2; const n = noche(), p = n ? (reloj - DIA) / (ALBA - DIA) : reloj / DIA; $('astro').style.left = p * 100 + '%'; $('reloj').classList.toggle('noche', n); $('reloj').classList.toggle('alerta', reloj >= OCASO && !n);
  const r = Math.max(0, CIERRE - reloj) | 0; $('fase').textContent = n ? `Noche ${dia} de 5` : dia === 5 ? 'Día 5 de 5' : reloj >= CIERRE ? 'Cerrando' : `${tactil ? `Día ${dia}: cierran en` : `Día ${dia} de 5, cierran en`} ${r / 60 | 0}:${String(r % 60).padStart(2, '0')}`;
  $('pista').textContent = blanco ? tactil ? '' : 'E  ' + blanco.txt : J.oculto ? 'Oculto' : ''; $('pista').classList.toggle('on', !!blanco || J.oculto); $('mira').classList.toggle('on', !!blanco);
  if (hudN++ % 6) return; $('meta').textContent = objetivo(); const o = H.objetivo, q = o?.pos && (typeof o.pos === 'function' ? o.pos() : o.pos), vuelve = !aSalvo() && !quinta && !epi && (!q || reloj >= OCASO), dx = J.x - (vuelve || !q ? 0 : q[0]), dz = J.z - (vuelve || !q ? 0 : q[1]); $('brujula').hidden = !(q || vuelve) || J.y < -.2; $('flecha').style.transform = `rotate(${Math.atan2(-dx * Math.cos(J.yaw) + dz * Math.sin(J.yaw), dx * Math.sin(J.yaw) + dz * Math.cos(J.yaw))}rad)`; $('dista').textContent = `${vuelve ? 'Refugio' : 'Objetivo'} a ${Math.round(Math.hypot(dx, dz))} m`;
  if (tactil) { const v = (u, on, t) => { const b = document.querySelector(`#botones [data-u=${u}]`); b.hidden = !on; if (t && b.lastChild.textContent !== t) b.lastChild.textContent = t; }; v('accion', !!blanco, blanco?.txt); v('comida', J.inv.comida && J.hambre < 70, `Comer (${J.inv.comida})`); v('botiquin', J.inv.botiquin && J.vida < 90, `Curarme (${J.inv.botiquin})`); v('pila', J.inv.pila && J.pila < 35, `Pila nueva (${J.inv.pila})`); v('bengala', J.inv.bengala && (noche() || miedo > .1 || senalada === 'bengala'), `Bengala (${J.inv.bengala})`); }
  else for (const [k, on] of [['comida', J.hambre < 35], ['botiquin', J.vida < 90], ['pila', J.pila < 35], ['bengala', miedo > .1]]) $('n-' + k).parentElement.classList.toggle('on', on && J.inv[k] > 0);
} let hudN = 0;
function objetivo() {
  if (!quinta && !epi && !aSalvo()) { if (noche()) return 'Escóndete hasta el amanecer'; if (reloj >= OCASO) return 'Vuelve al Refugio'; }
  return H.objetivo?.txt || '';
}
// Guía, diálogos y puente con la historia.
let vioMapa = false, elecc = null, senalada = ''; const celdas5 = [], soga = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, 3.4, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa08050, roughness: .95 }));
function guia(txt, boton) { $('guia').hidden = !txt; senalada = txt && boton || ''; document.querySelectorAll('.senala').forEach(b => b.classList.remove('senala')); if (!txt) return; $('guiaT').textContent = txt; $('saltar').textContent = tactil ? 'Saltar el aprendizaje' : 'Enter: saltar el aprendizaje'; if (tactil && boton) document.querySelector(`#tactil [data-u=${boton}]`)?.classList.add('senala'); }
const saltar = () => { if (intro) { intro(); return; } if ($('guia').hidden) return; J.luz = J.agachado = false; J.inv.bengala = Math.max(2, J.inv.bengala); J.inv.comida = Math.max(1, J.inv.comida); J.hambre = 100; ui(); H.inicia(1, 'libre'); }; $('saltar').onclick = saltar;
function caja(n, t) { $('dialogo').hidden = n === null; if (n === null) return; $('dlgN').textContent = n; $('dlgN').hidden = !n; $('dlgT').textContent = t; $('voz').classList.remove('on'); }
$('dialogo').onclick = () => H.sigue(); const espera = s => new Promise(r => setTimeout(r, s * 1000));
const H = new Historia({ J, OCASO, CIERRE, DIA, rastro, choca, bloq, dice, caja, aSalvo, noche, W: () => W, reloj: () => reloj, dia: () => dia, bengalas: () => bengalas, vioMapa: () => vioMapa,
  voz(P, t, min = .62) {                              // más baja y de lado según dónde esté quien habla
    const n = P?.nombre ?? ''; if (P?.x === undefined) return S.voz(n, t, 1, 0, n === 'Samuel' || n === 'Voz grabada' ? 0 : .22); const x = P.x - J.x, z = P.z - J.z, d = Math.hypot(x, z) || 1; return S.voz(n, t, Math.max(min, Math.min(1, 3.5 / d)), Math.min(1, d / 2) * .55 * (x * Math.cos(J.yaw) - z * Math.sin(J.yaw)) / d); },
  guia: t => guia(t), muestraGuia: (pc, tac, b) => guia(tactil ? tac : pc, b), da: (k, n) => { J.inv[k] += n; ui(); }, adelanta: t => { if (reloj < t) rapido = t; }, nombre: () => { J.nombre = true; }, sella: v => { sellada = v; }, guardaFase: () => { guardado = { ...instante(), fase: 1 }; escribir('balam-partida', JSON.stringify(guardado)); },
  async aprende(pc, tac, f, b, prepara) { prepara?.(); vioMapa = false; const ref = { yaw: J.yaw, x: J.x, z: J.z }; guia(tactil ? tac : pc, b); await H.hasta(() => f(ref)); guia(null); S.recoge(); },
  elige: (q, ops) => new Promise(r => { elecc?.(-1); const fin = i => { if (elecc !== fin) return; elecc = null; $('eleccion').hidden = true; r(i); }; elecc = fin; $('eleT').textContent = q; $('eleO').innerHTML = ''; ops.forEach((o, i) => { const b = document.createElement('button'); b.textContent = tactil ? o : `${i + 1}  ${o}`; b.onclick = () => fin(i); $('eleO').append(b); }); $('eleccion').hidden = false; const x = J.x, z = J.z; H.hasta(() => elecc !== fin || Math.hypot(J.x - x, J.z - z) > 4.5).then(() => fin(-1)); }),
  async noria(f) {                                   // llegada: la noria sube la plataforma desde el pozo
    Object.assign(J, { x: -7, z: -8, yaw: -2.4, pit: .5 }); let t = 0, ya = false; const dur = 23; J.fijo = { x: -7, z: -8, y: -24, temblor: .8 }; W.noria.pon(-24, 0); intro = () => { ya = true; }; if (!tactil) dice('Enter: saltar la llegada', 4); f(); let g = 0;
    await H.hasta(dt => { t += dt; const k = Math.min(1, t / dur), y = ya ? 0 : -24 * (1 - (k * k * (3 - 2 * k))); J.fijo.y = y; J.fijo.temblor = y < -.05 ? .5 : 0; W.noria.pon(y, y * .42); if ((g += dt) > .85) { g = 0; S.engrane(); } return y >= 0; });
    intro = null; H.apagaCaja(); H.cola = null; J.fijo = null; J.y = 0; S.portazo(); W.noria.pon(0, 0); },
  async cuerda(h) {                                  // noche 1: el círculo, la cuerda y el golpe
    const { bruno, dario, lia, itzel, nando } = h.per, corro = Object.values(h.per); h.obj('Escucha a Bruno'); h.sentarTodos(); Object.assign(bruno, { x: -1.6, z: 3.1, anim: 'quieto' }); bruno.mira(J.x, J.z);
    await h.habla('bruno', 'Primera noche. Aquí nadie llega con nombre, así que nadie te lo va a exigir.'); await h.habla('bruno', 'Pero quien se sienta en este círculo tira de la cuerda. Es la costumbre, y es divertido.'); await h.habla('dario', 'Me toca con el nuevo. Agárrate, que no aviso dos veces.');
    J.agachado = J.luz = false; J.fijo = { x: -2.5, z: 6.4, y: 0, yaw: -Math.PI / 2, pit: -.08 }; Object.assign(dario, { x: 1.7, z: 6.4, rumbo: -Math.PI / 2, objR: -Math.PI / 2, anim: 'tira', destino: null }); soga.position.set(-.35, 1.12, 6.4); scene.add(soga);
    for (const p of corro) if (p !== dario) { const i = corro.indexOf(p); p.anim = 'aplaude'; p.x = -4 + i * .9; p.z = i % 2 ? 9.1 : 3.7; p.rumbo = p.objR = i % 2 ? Math.PI : 0; } h.obj(tactil ? 'Toca el botón naranja muchas veces' : 'Pulsa E muchas veces para tirar'); J.tirar = 1; let t = 0, f = 0, n = 1;
    await h.hasta(dt => { t += dt; f += (J.tirar - n) * .085 - dt * .3; n = J.tirar; f = Math.max(-1, Math.min(1, f)); J.fijo.dx = -f * .5; J.fijo.temblor = .6; dario.x = 1.7 - f * .6; soga.position.x = -.35 - f * .5; return t > 9 || (f >= 1 && t > 3); });
    J.tirar = false; scene.remove(soga); S.herida(); const gano = f > 0; Object.assign(J.fijo, { alt: .28, pit: 1.25, v: 9, ladea: .5, temblor: 0 }); dano = 1; await h.pausa(.45); S.portazo(); const T = $('telon'); T.classList.add('golpe', 'on'); const tk = h.tok; for (const [x, s] of [['', 1.2], ['Agua que sube.', 2], ['Una mujer que da cuerda a un reloj.', 2.6], ['«Cuídamelo, ', 1.6], ['Samuel.', 2.6]]) { T.textContent = x; if (x.startsWith('«')) S.voz('La Relojera', 'Cuídamelo, Samuel.', .9, 0, .4); else if (x && x !== 'Samuel.') S.voz('', x, .8, 0, .3); T.classList.toggle('grande', x === 'Samuel.'); await espera(s); }
    T.classList.remove('on', 'golpe'); if (tk !== h.tok) return; Object.assign(lia, { x: -1.4, z: 5.9, anim: 'agacha' }); lia.mira(-2.5, 6.4); Object.assign(J.fijo, { ladea: .12, pit: .75, yaw: -1.3 }); for (const p of corro) if (p !== lia) p.anim = 'quieto';
    await h.habla('lia', `${gano ? 'Ganaste, y luego perdiste contra una piedra.' : 'Perdiste contra Darío y contra una piedra.'} ¿Cuántos dedos ves?`); T.classList.remove('grande'); await h.habla({ nombre: '' }, 'Samuel. Me llamo Samuel.'); J.fijo = null; J.pit = 0; corro.forEach(p => { p.anim = 'aplaude'; p.mira(J.x, J.z); }); lia.anim = 'aplaude';
    await h.habla('bruno', '¡Samuel! Ya era hora. Sírvanle doble a Samuel.'); await h.habla('dario', 'Buen golpe, Samuel. Mañana te enseño a caer.'); await h.habla('itzel', 'Duerme. Mañana sales conmigo.'); h.libera(); },
  quinto() {                                         // quinta noche: se abren ocho muros más y entran todos los Balam
    quinta = true; for (const [x, z] of L.BRECHAS) W.extra.add(id(x, z)); S.portazo(); balams.forEach(b => b.quita(scene)); balams = []; celdas5.length = 0; for (let z = L.R0; z <= L.R1; z += 2) for (let x = L.R0; x <= L.R1; x += 2) celdas5.push([x, z]); celdas5.push(...W.celdas.filter(([x, z]) => Math.hypot(x - C, z - C) < 11));
    const c = W.celdas.filter(([x, z]) => { const d = Math.max(Math.abs(x - C), Math.abs(z - C)); return d >= 8 && d <= 11; }), n = Math.max(4, 8 - intentos); for (let i = 0; i < n; i++) { const q = c[(i + Math.random()) / n * c.length | 0], b = new Balam(scene, mundo(q[0]), mundo(q[1])); b.estado = 'investiga'; b.meta = [(Math.random() - .5) * 30, (Math.random() - .5) * 30]; balams.push(b); } } });
const svg = i => `<svg viewBox="0 0 100 100"><path d="${GLIFOS[i][1]}"/></svg>`;
function dibujaMapa() {
  const c = $('plano'), g = c.getContext('2d'), s = c.width / N, m = J.mapas[W.k], p = W.pat[W.k], cx = x => (x + .5) * s; g.fillStyle = '#b9a47a'; g.fillRect(0, 0, c.width, c.width);
  g.strokeStyle = '#a99268'; g.lineWidth = 3; for (let i = -N; i < N; i += 1.2) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo((i + N) * s, c.width); g.stroke(); }
  for (const i of m) { const x = i % N, z = i / N | 0, mu = !L.enRefugio(x, z) && !(x % 2 && z % 2) && !esPaso(x, z) && p[i]; g.fillStyle = L.enRefugio(x, z) ? '#7f9a4a' : mu ? '#2b2319' : '#f4e6c4'; g.fillRect(x * s - .4, z * s - .4, s + .8, s + .8); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; const rot = (t, x, y, q, col = '#1d150b', ha = '#f4e6c4') => { g.font = `600 ${q}px Barlow, sans-serif`; g.lineWidth = q * .24; g.lineJoin = 'round'; g.strokeStyle = ha; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  for (const q of W.puertas) { g.fillStyle = q.ab > .3 ? '#7f9a4a' : '#c23a1c'; g.fillRect(q.x * s, q.z * s, s, s); }
  for (const e of W.estelas) { const x = baldosa(e.x), z = baldosa(e.z); if (J.halladas.includes(e.i)) { g.fillStyle = '#c8501a'; g.beginPath(); g.arc(cx(x), cx(z), s * .85, 0, 7); g.fill(); rot('✓', cx(x), cx(z), s * 1.2, '#fff', '#c8501a'); }
    else { const a = cx(x < C ? 4 : 26), b = cx(z < C ? 4 : 26); g.setLineDash([12, 10]); g.lineWidth = 5; g.strokeStyle = '#c8501a'; g.beginPath(); g.arc(a, b, s * 4.2, 0, 7); g.stroke(); g.setLineDash([]); rot('?', a, b, s * 2.6, '#c8501a'); } }
  const [sx, sz] = W.lug.salida, vs = J.halladas.length === 4 || m.has(id(sx, sz)); if (vs && !epi) { g.fillStyle = '#1f6fb5'; g.fillRect(sx * s - 5, sz * s - 5, s + 10, s + 10); const lim = v => Math.min(c.width - s * 5, Math.max(s * 5, v)); rot('Sala del reloj', lim(cx(sx)), Math.min(c.width - s, Math.max(s, cx(sz) + (sz > C ? -1.7 : 1.7) * s)), s * 1.3, '#1f6fb5'); }
  rot('Refugio', cx(C), cx(C) + (J.z > 0 ? -2.6 : 3) * s, s * 1.3); const jx = (J.x / T + C + .5) * s, jz = (J.z / T + C + .5) * s;
  { const o = H.objetivo, q = o?.pos && (typeof o.pos === 'function' ? o.pos() : o.pos); if (q && Math.abs(q[0]) < 78 && Math.abs(q[1]) < 78) { const x = (q[0] / T + C + .5) * s, y = (q[1] / T + C + .5) * s; g.fillStyle = '#ff7430'; g.strokeStyle = '#1d150b'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, s * .6, 0, 7); g.stroke(); g.fill(); } }
  g.save(); g.translate(jx, jz); g.rotate(-J.yaw); g.fillStyle = '#e0301a'; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -s * 1.2); g.lineTo(s * .85, s * .9); g.lineTo(0, s * .45); g.lineTo(-s * .85, s * .9); g.closePath(); g.stroke(); g.fill(); g.restore(); rot('Tú', jx, jz + (jz > c.width - s * 3 ? -2 : 2) * s, s * 1.2, '#e0301a');
  $('ahora').textContent = (objetivo() || 'Conoce el Refugio') + '.'; $('forma').textContent = `Hoy el laberinto tiene la forma ${LETRA[W.k]}. Cada noche cambia, y hay solo tres: A, B y C, por turnos. Lo que dibujes hoy te servirá cuando vuelva la ${LETRA[W.k]}. Mañana toca la ${LETRA[patronDia(dia + 1)]}.`; $('lSalida').hidden = !vs;
  $('notas').innerHTML = [0, 1, 2, 3].map(o => { const e = W.estelas.find(e => e.orden === o && J.halladas.includes(e.i)); return `<li>${e ? svg(e.glifo) : '<b>?</b>'}${o + 1}.º ${e ? GLIFOS[e.glifo][0] : 'por hallar'}</li>`; }).join('');
}
function muestra(i) { for (const p of document.querySelectorAll('.pantalla')) p.hidden = p.id !== i; $('hud').hidden = !!i; document.querySelector(`#${i || 'x'} button`)?.focus({ preventScroll: true }); }
let elegido = [];
function abrePanel() { modo = 'panel'; elegido = []; suelta(); pinta(); muestra('panel'); }
function pinta() { $('elegidos').innerHTML = [0, 1, 2, 3].map(i => `<li>${elegido[i] === undefined ? '' : svg(elegido[i])}</li>`).join(''); $('sabido').textContent = J.halladas.length < 4 ? `Has calcado ${J.halladas.length} de 4 glifos. Un error hará ruido.` : 'Marca los cuatro glifos en el orden de sus puntos.'; }
$('teclado').innerHTML = GLIFOS.map((g, i) => `<button data-g="${i}" aria-label="${g[0]}">${svg(i)}</button>`).join('');
$('teclado').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.clic(); elegido.push(+b.dataset.g); pinta(); if (elegido.length < 4) return;
  if (elegido.every((g, i) => g === W.lug.clave[i])) { W.salida.abre = true; S.estela(); S.portazo(); sigue(); dice('La puerta de la sala se abre.', 5); } else { S.error(); sigue(); balams.forEach(b => b.oye(J.x, J.z)); dice(noche() ? 'Clave errónea. Algo te ha oído.' : 'Clave errónea.', 4); } };
$('cierraPanel').onclick = () => sigue();

const lienzo = ren.domElement; let trabado = false, arrastra = false, cerro = -1e4; const recien = () => performance.now() - cerro < 500; function cierraMapa() { cerro = performance.now(); sigue(); }
function suelta() { trabado = false; if (document.pointerLockElement) document.exitPointerLock(); for (const k in tecla) tecla[k] = false; }
function atrapa() { if (tactil || document.pointerLockElement) return; try { const p = lienzo.requestPointerLock(); p?.catch?.(() => {}); } catch { /* se mira arrastrando */ } }
function sigue() { muestra(null); modo = 'juego'; S.pausar(false); atrapa(); }
function pausa() { if (modo !== 'juego') return; modo = 'pausa'; suelta(); S.pausar(true); muestra('pausa'); }
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) trabado = true; else if (trabado) { trabado = false; if (modo === 'mapa') cierraMapa(); else if (!recien()) pausa(); } });   // Esc con el mapa abierto solo cierra el mapa
document.addEventListener('visibilitychange', () => document.hidden && pausa()); addEventListener('blur', () => { for (const k in tecla) tecla[k] = false; });
const gira = (x, y, k = .0021) => { J.yaw -= x * k * sens; J.pit = Math.max(-1.5, Math.min(1.5, J.pit - y * k * sens)); };
lienzo.addEventListener('mousedown', () => { if (modo === 'mapa') return cierraMapa(); if (modo !== 'juego' || tactil) return; if (trabado && !elecc) H.sigue(); arrastra = true; if (!trabado) atrapa(); }); addEventListener('mouseup', () => arrastra = false);
addEventListener('mousemove', e => { if (modo === 'juego' && (trabado || arrastra || !tactil && !elecc)) gira(e.movementX, e.movementY); });
const ACC = { KeyF: 'luz', KeyG: 'bengala', KeyE: 'accion', KeyC: 'agacha', KeyM: 'mapa', Tab: 'mapa', KeyQ: 'botiquin', KeyR: 'pila', KeyT: 'comida' };
addEventListener('keydown', e => { if (modo === 'panel' && e.code === 'Escape') return sigue(); if (modo === 'mapa' && !e.repeat && ['KeyM', 'Tab', 'Escape', 'KeyP'].includes(e.code)) { e.preventDefault(); return cierraMapa(); } if (modo !== 'juego') return; if (!trabado && !e.repeat && e.code !== 'Escape' && e.code !== 'KeyP') atrapa(); if (e.code === 'Enter' && !e.repeat) { if (intro || !$('guia').hidden) return saltar(); H.sigue(); return; } if (elecc && /^(Digit|Numpad)[1-3]$/.test(e.code)) return elecc(+e.code.slice(-1) - 1); if (e.code === 'Escape' || e.code === 'KeyP') return recien() ? undefined : pausa(); if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); tecla[e.code] = true; if (ACC[e.code] && !e.repeat) usa(ACC[e.code]); });
addEventListener('keyup', e => tecla[e.code] = false);
if (tactil) { $('tactil').hidden = false; document.body.classList.add('dedos'); let pal = null, mir = null;
  lienzo.addEventListener('pointerdown', e => { if (e.clientX < innerWidth * .42 && !pal) { pal = { i: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('palanca'); s.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`; s.hidden = false; } else if (!mir) mir = { i: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (pal?.i === e.pointerId) { const dx = (e.clientX - pal.x) / 52, dy = (e.clientY - pal.y) / 52, d = Math.max(1, Math.hypot(dx, dy)); tac.x = dx / d; tac.y = -dy / d; $('palanca').firstElementChild.style.transform = `translate(${dx / d * 34}px,${dy / d * 34}px)`; } else if (mir?.i === e.pointerId && modo === 'juego') { gira(e.clientX - mir.x, e.clientY - mir.y, .0052); mir.x = e.clientX; mir.y = e.clientY; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (pal?.i === e.pointerId) { pal = null; tac.x = tac.y = 0; $('palanca').hidden = true; } if (mir?.i === e.pointerId) mir = null; }); }
document.querySelectorAll('[data-u]').forEach(b => b.onclick = () => modo === 'juego' && usa(b.dataset.u)); $('bPausa').onclick = pausa;

async function monta(semilla) {
  modo = 'carga'; $('carga').hidden = false; document.querySelectorAll('.pantalla').forEach(p => p.hidden = true); H.reinicia(); scene.clear(); scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0, .012); viste(scene); balams = []; objetos = []; bengalas = [];
  W = await Mu.crear(scene, semilla, (p, t) => { $('avance').style.width = p * 100 + '%'; $('cargaTxt').textContent = t; }, tactil); recursos(Mu.cache.m); await cargar(); H.poblar(scene); ajusta(); if (!envs.length) { const l = []; for (const t of ENV_T) { luz(0, t); l.push(pm.fromScene(eCielo, 0, .1, 400, { size: 64 })); } envs = l; } envI = -1; luz(0); W.mirar(0, 14); $('avance').style.width = '97%'; await new Promise(r => setTimeout(r, 20)); await ren.compileAsync(scene, cam); $('carga').hidden = true;
}
function menu() { modo = 'menu'; reloj = 351; epi = quinta = false; J.fijo = null; J.y = 0; Object.assign(J, { x: 0, z: 40 }); W.extra.clear(); W.taller.visible = false; W.noria.pon(0, 0); H.reinicia(); H.libera(); $('eleccion').hidden = true; elecc = null; W.poner(0); W.puertas.forEach(p => { p.ab = 1; p.mueve(); }); $('continuar').hidden = !guardado; if (guardado) $('continuar').textContent = `Continuar en el día ${Math.min(5, guardado.dia)}`; $('nueva').className = guardado ? 'sec' : ''; muestra('menu'); $('hud').hidden = true; }
const entra = d => { S.iniciar(); S.cargaVoces(); comienza(d); sigue(); };
const semillaNueva = () => Math.random() * 1e6 | 0;
$('nueva').onclick = async () => { S.iniciar(); atrapa(); if (guardado) { guardado = null; await monta(semillaNueva()); } entra(null); }; $('continuar').onclick = () => entra(guardado);
const AYUDA = [['Moverte', 'W A S D', 'Arrastra a la izquierda', ''], ['Mirar', 'Ratón', 'Desliza a la derecha', ''], ['Correr', 'Mayús', 'Correr', 'Gasta aguante y hace mucho ruido.'], ['Agacharte', 'C', 'Agacharme', 'Haces menos ruido. Dentro de la maleza quedas oculto.'], ['Usar', 'E', 'Botón naranja', 'Habla, recoge objetos, calca estelas, duerme y avanza los diálogos.'], ['Mapa', 'M', 'Mapa', 'Detiene el juego y muestra lo que ya exploraste.'], ['Linterna', 'F', 'Linterna', 'Gasta pila. De noche el Balam ve la luz desde lejos.'], ['Bengala', 'G', 'Bengala', 'Espanta al Balam unos segundos. En celular aparece de noche.'], ['Comer', 'T', 'Comer', 'Con hambre corres menos. En celular aparece si tienes hambre.'], ['Curarte', 'Q', 'Curarme', 'Usa un botiquín. En celular aparece si estás herido.'], ['Cambiar pila', 'R', 'Pila nueva', 'Recarga la linterna. En celular aparece si queda poca.']];
$('controles').innerHTML = AYUDA.map(a => `<li><b>${a[tactil ? 2 : 1]}</b><span>${a[0]}${a[3] ? '. ' + (tactil ? a[3] : a[3].split(' En celular')[0]) : ''}</span></li>`).join(''); let deAyuda = 'menu';
document.querySelectorAll('.abreAyuda').forEach(b => b.onclick = () => { deAyuda = b.closest('section').id; muestra('ayuda'); $('ayuda').scrollTop = 0; }); $('cierraAyuda').onclick = () => muestra(deAyuda); $('cierraMapa').onclick = () => cierraMapa(); if (tactil) $('cierraMapa').textContent = 'Cerrar'; else $('mapa').onclick = () => modo === 'mapa' && cierraMapa();
$('seguir').onclick = () => sigue(); { const b = $('salir'), t = b.textContent; let seguro = 0; b.onclick = () => { if (!seguro) { b.textContent = '¿Seguro? Pierdes lo hecho hoy'; seguro = setTimeout(() => { seguro = 0; b.textContent = t; }, 4000); return; } clearTimeout(seguro); seguro = 0; b.textContent = t; S.pausar(false); menu(); }; }
addEventListener('wheel', e => { if (modo === 'mapa' && trabado) $('mapa').scrollTop += e.deltaY; }, { passive: true }); $('reintenta').onclick = () => entra(guardado); $('otra').onclick = async () => { await monta(semillaNueva()); entra(null); };
{ const v = leer('balam-voces'), e = $('voces'); e.value = v ?? 1; S.volumenVoz(+e.value); e.oninput = () => { S.volumenVoz(+e.value); escribir('balam-voces', e.value); }; }
$('calidad').value = ajuste; $('calidad').onchange = e => { ajuste = e.target.value; calidad = ajuste === 'auto' ? 'media' : ajuste; techo = false; bien = 0; escala = 1; escribir('balam-graficos', ajuste); ajusta(); };
$('verFps').checked = verFps; $('fps').hidden = !verFps; $('verFps').onchange = e => { verFps = e.target.checked; $('fps').hidden = !verFps; escribir('balam-fps', verFps ? '1' : '0'); }; $('sens').value = sens; $('sens').oninput = e => { sens = +e.target.value; escribir('balam-sens', sens); };

let veces = 1, ant = performance.now(), sMs = 0, nMs = 0;
function cuadro(ah) {
  requestAnimationFrame(cuadro); if (modo === 'carga') { ant = ah; return; } const bruto = ah - ant, dt = Math.min(.05, bruto / 1000); ant = ah; if (modo === 'pausa' || modo === 'mapa' || dt <= 0) return; Mu.tiempo.value += dt; pase.uniforms.t.value = ah / 1000;
  if (modo === 'menu') { const t = Mu.tiempo.value * .018; H.tick(dt); cosas(dt); cam.position.set(2.2 + Math.sin(t) * 1.5, 1.9, 12.5); cam.lookAt(-3 + Math.sin(t), 4.2, -20); miedo = dano = temblor = 0; foco.intensity = 0; linterna.visible = false; }
  else if (modo === 'juego') for (let v = 0; v < veces && modo === 'juego'; v++) { jugador(dt); muros(dt); cosas(dt); reglas(dt); if (modo === 'juego') { H.tick(dt); buscaAccion(); } hud(); }
  dano = Math.max(0, dano - dt * .9); pase.uniforms.dano.value = Math.max(dano, J.vida < 35 && modo === 'juego' ? .35 : 0); pase.uniforms.miedo.value = miedo; luz(dt); S.ambiente(dt, noche() ? 1 : 0, temblor, modo === 'juego' ? miedo : 0); ojo(dt); comp.render(dt);
  if (!document.hidden && bruto < 1500 && modo !== 'mapa') { sMs += bruto; if (++nMs >= 40 || sMs > 2500) { const m = sMs / nMs; $('fps').textContent = `${Math.round(1000 / m)} FPS`; regula(m); sMs = nMs = 0; } }
}
// Ajusta resolución y calidad para acercarse a 60 cuadros por segundo.
let bien = 0, techo = false; const minimo = tactil ? .6 : .55;
let fija = false;
function regula(m) {
  if (fija) return;
  if (m > 21 && escala > minimo) { bien = 0; escala = Math.max(minimo, escala * Math.min(.93, Math.max(.65, Math.sqrt(17 / m)))); mide(); }
  else if (m > 24 && ajuste === 'auto' && calidad !== 'baja') { calidad = calidad === 'alta' ? 'media' : 'baja'; techo = true; ajusta(); }
  else if (m < 17.6 && ajuste === 'auto' && ++bien > 7 && !techo) { bien = 0; if (escala < 1) { escala = Math.min(1, escala * 1.12); mide(); } else if (calidad === 'media' && !tactil) { calidad = 'alta'; techo = true; ajusta(); } }
}
async function arranca(d) { guardado = lee(d?.partida); if (!guardado) try { guardado = lee(JSON.parse(leer('balam-partida'))); } catch { guardado = null; } await monta(guardado?.semilla ?? semillaNueva()); menu(); requestAnimationFrame(cuadro); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ partida: guardado })); if (hot?.ready) hot.ready(arranca); else arranca(hot?.data);
if (location.hash === '#depurar') window.balam = { J, usa, lee, get W() { return W; }, get balams() { return balams; }, get reloj() { return reloj; }, set reloj(v) { reloj = v; }, get modo() { return modo; }, get objetos() { return objetos; }, get moviendo() { return moviendo; }, get dia() { return dia; }, bloq, choca, tecla, cam, ren, H, gana, set veces(v) { veces = v; }, get lum() { const g = ren.getContext(), p = new Uint8Array(4); g.readPixels(9, 9, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); return [...p]; }, get rapido() { return rapido; }, get intro() { return intro; }, saltar, get elecc() { return elecc; }, get quinta() { return quinta; }, get epi() { return epi; }, set dia5(v) { dia = v; }, comienza, instante, amanece, set fija(v) { fija = v; escala = 1; mide(); }, get blanco() { return blanco?.txt; }, get calidad() { return calidad; }, get escala() { return escala; } };
