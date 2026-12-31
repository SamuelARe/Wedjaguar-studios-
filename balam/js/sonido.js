// Todo el sonido se sintetiza con Web Audio: viento, pasos, muros, bestias, latido.
import VOCES from '../datos/voces.js';
let ac, sal, volVoz = 1, hablando = null, turno = 0; const packs = {};
let ruidoBuf, viento, grave, latido = 0;
export function iniciar() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    sal = ac.createDynamicsCompressor(); const m = ac.createGain(); m.gain.value = .8; sal.connect(m).connect(ac.destination);
    ruidoBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = ruidoBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    viento = bucle('bandpass', 380, .7); grave = bucle('lowpass', 85, 1); viento.g.gain.value = .05; grave.g.gain.value = 0;
    const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = .11; og.gain.value = 170; o.connect(og).connect(viento.f.frequency); o.start();
  } catch { ac = null; }
}
function bucle(tipo, f, q) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = ruidoBuf; s.loop = true; b.type = tipo; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(g).connect(sal); s.start(); return { f: b, g }; }
function golpe(f, dur, vol, pan = 0, tipo = 'lowpass', q = 1) {
  if (!ac || vol < .002) return; const t = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
  s.buffer = ruidoBuf; b.type = tipo; b.frequency.value = f; b.Q.value = q; p.pan.value = pan;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b).connect(g).connect(p).connect(sal); s.start(t, Math.random() * 2); s.stop(t + dur);
}
function tono(f0, f1, dur, vol, pan = 0, tipo = 'sawtooth', corte = 900, vib = 0) {
  if (!ac || vol < .002) return; const t = ac.currentTime, o = ac.createOscillator(), b = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
  o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); b.type = 'lowpass'; b.frequency.value = corte; p.pan.value = pan;
  if (vib) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = vib; vg.gain.value = f0 * .35; v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + dur); }
  g.gain.setValueAtTime(.0008, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.12, dur * .2)); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(b).connect(g).connect(p).connect(sal); o.start(t); o.stop(t + dur);
}
export const paso = (v, hierba) => { golpe(hierba ? 1500 : 620, .11, v * .5, Math.random() * .3 - .15, hierba ? 'bandpass' : 'lowpass'); golpe(hierba ? 240 : 130, .09, v); };
export const zarpa = (v, p) => { golpe(170, .16, v, p); golpe(2600, .05, v * .35, p, 'bandpass', 6); };
export const rugido = (v, p) => { tono(95, 42, 1.7, v, p, 'sawtooth', 700, 27); tono(150, 60, 1.5, v * .5, p, 'square', 500, 34); golpe(420, 1.4, v * .7, p, 'bandpass', 2); };
export const acecho = (v, p) => { tono(52, 40, 1.4, v, p, 'sawtooth', 300, 19); };
export const cuerno = () => { for (const f of [73, 110, 146]) { tono(f, f * .97, 4.2, .15, 0, 'sawtooth', 520); } };
export const portazo = () => { golpe(75, 1.6, 1); golpe(300, .5, .4); };
export const recoge = () => { tono(420, 640, .16, .08, 0, 'triangle', 3000); golpe(3200, .05, .08, 0, 'bandpass', 3); };
export const clic = () => golpe(2800, .03, .18, 0, 'bandpass', 4);
export const estela = () => { for (const [i, f] of [220, 277, 330, 440].entries()) setTimeout(() => tono(f, f, 2.4, .07, i * .3 - .45, 'sine', 4000), i * 130); };
export const error = () => tono(95, 60, .9, .25, 0, 'square', 420);
export const herida = () => { golpe(500, .28, .7); tono(170, 70, .35, .25, 0, 'triangle'); };
export const bengala = () => golpe(4200, 1.1, .2, 0, 'highpass');
export function ambiente(dt, noche, temblor, miedo) {
  if (!ac) return; const t = ac.currentTime;
  viento.g.gain.setTargetAtTime(.045 + noche * .05, t, 1); grave.g.gain.setTargetAtTime(temblor * 1.1, t, .25);
  if (miedo > .05) { latido -= dt; if (latido <= 0) { latido = 1.05 - miedo * .6; tono(62, 38, .16, .2 + miedo * .5, 0, 'sine'); setTimeout(() => tono(54, 34, .16, .12 + miedo * .35, 0, 'sine'), 170); } }
}
export const pausar = p => ac && (p ? ac.suspend() : ac.resume());

export const campana = () => { for (const [f, d, v] of [[196, 5, .16], [294, 4, .09], [392.5, 3, .07], [523, 2, .05], [741, 1.2, .03]]) tono(f, f * .996, d, v, 0, 'sine', 5000); golpe(1800, .06, .25, 0, 'bandpass', 3); };
export const engrane = () => { golpe(260, .12, .28, Math.random() - .5); golpe(900, .05, .12, Math.random() - .5, 'bandpass', 5); };

// ---- Voces grabadas: cada personaje tiene un archivo con sus frases seguidas; el índice dice dónde empieza cada una ----
const pack = n => packs[n] ||= fetch(`voces/${n}.mp3`).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).catch(() => { delete packs[n]; return null; });
export const cargaVoces = () => { for (const n of new Set(Object.values(VOCES).map(v => v[0]))) pack(n); };
export const hayVoz = (q, t) => VOCES[q + '|' + t]?.[3] || 0;
export const volumenVoz = v => { volVoz = v; if (hablando) hablando.g.gain.value = hablando.v * v; };
export function calla() { turno++; const h = hablando; hablando = null; if (h) { h.g.gain.setTargetAtTime(0, ac.currentTime, .03); h.s.stop(ac.currentTime + .15); } }
export async function voz(q, t, vol = 1, pan = 0, eco = 0) {  // devuelve los segundos que dura, o 0 si no se pudo oír
  calla(); const m = turno, i = VOCES[q + '|' + t]; if (!ac || !i || !volVoz) return 0; const d = await pack(i[0]); if (!d || m !== turno) return 0;
  let b; try { b = await ac.decodeAudioData(d.slice(i[1], i[1] + i[2])); } catch { return 0; } if (m !== turno) return 0;
  const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = b; g.gain.value = vol * volVoz; p.pan.value = pan; s.connect(g).connect(p).connect(sal);
  if (eco) { const e = ac.createDelay(1), eg = ac.createGain(), f = ac.createBiquadFilter(); e.delayTime.value = .17; eg.gain.value = eco; f.type = 'lowpass'; f.frequency.value = 1800; p.connect(e).connect(f).connect(eg).connect(sal); eg.connect(e); setTimeout(() => { eg.disconnect(); e.disconnect(); }, b.duration * 1000 + 3000); }
  s.onended = () => { if (hablando?.s === s) hablando = null; }; hablando = { s, g, v: vol }; s.start(); return b.duration;
}
