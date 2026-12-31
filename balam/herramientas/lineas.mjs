// Reúne todas las frases habladas del juego: [personaje, texto]. Uso: node lineas.mjs > lineas.json
import fs from 'fs'; const R = new URL('..', import.meta.url).pathname, h = fs.readFileSync(R + 'js/historia.js', 'utf8'), m = fs.readFileSync(R + 'js/main.js', 'utf8'), l = new Map(), pon = (q, t) => l.set(q + '|' + t, [q, t]);
const trozo = n => { const i = h.indexOf(`const ${n} = `) + n.length + 9; return h.slice(i, h.indexOf('\n', h.indexOf(n === 'RUMOR' ? ']];' : '] };', i) + 1)); };
const pal = () => 0, REP = new Function('pal', `return ${trozo('REPARTO')}`)(pal), CH = new Function(`return ${trozo('CHARLA')}`)(), RU = new Function(`return ${trozo('RUMOR')}`)(), N = Object.fromEntries(Object.entries(REP).map(([k, v]) => [k, v[0]]));
for (const [k, d] of Object.entries(CH)) for (const c of d) pon(N[k], c[0]); for (const [n, t] of RU) pon(n, t);
for (const s of [h, m]) { for (const a of s.matchAll(/\.habla\('(\w+)', (['`])((?:(?!\2|\$\{).)+)\2\)/g)) pon(N[a[1]], a[3]); for (const a of s.matchAll(/\.habla\((rel|r|\{ nombre: '([^']*)' \}), '([^']+)'\)/g)) pon(a[1] === 'rel' ? 'Voz grabada' : a[1] === 'r' ? 'La Relojera' : a[2], a[3]); }
// Frases que se arman en el momento
for (const a of ['Piedra', 'Papel', 'Tijeras']) for (const b of ['¡Empate!', 'Esa fue tuya.', '¡Mía!']) pon('Nando', `${a}. ${b}`);
for (const t of h.matchAll(/yo > el \? '([^']+)' : '([^']+)'/g)) { pon('Nando', t[1]); pon('Nando', t[2]); }
const lista = (ini, q) => { const i = h.indexOf(ini); if (i < 0) throw ini; return [...h.slice(i, h.indexOf(q, i)).matchAll(/'([^']+)'/g)].map(a => a[1]); };
for (const t of lista("['Eso quería oír", ']')) pon('Darío', t); { const p = lista("[['itzel', 'Yo abro", ']];'); for (let i = 0; i < p.length; i += 2) pon(N[p[i]], p[i + 1]); }
for (const a of h.slice(h.indexOf("{ itzel: '¡"), h.indexOf('}[k]')).matchAll(/(\w+): '([^']+)'/g)) pon(N[a[1]], a[2]);
{ const i = m.indexOf("gano ? 'Ganaste"), [, a, b, c] = m.slice(i).match(/'([^']+)' : '([^']+)'\}([^`]+)`/); pon('Lía', a + c); pon('Lía', b + c); }
for (const a of h.matchAll(/\.habla\((van\[|this\.siguen)[^']*(?:\{ nombre: 'Samuel' \}, )?'([^']+)'\)/g)) for (const q of ['Itzel', 'Lía', 'Nando', 'Teo', ...(a[1] === 'van[' ? ['Samuel'] : [])]) pon(q, a[2]);
for (const t of ['Uno.', 'Dos.', 'Tres.', 'Cuatro.', 'Cinco.', 'Agua que sube.', 'Una mujer que da cuerda a un reloj.']) pon('', t); pon('La Relojera', 'Cuídamelo, Samuel.');
export default [...l.values()]; if (process.argv[1].endsWith('lineas.mjs')) console.log(JSON.stringify([...l.values()], null, 0));
