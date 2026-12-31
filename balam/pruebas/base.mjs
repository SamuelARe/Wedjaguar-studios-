import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/')('playwright'); const raiz = process.env.RAIZ || '/home/user/laberinto', tipo = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
export async function abre(op = {}) {
  const s = http.createServer((q, r) => { const f = path.join(raiz, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': tipo[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 960, height: 540 }, ...op });
  p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log('CONSOLA', m.text().slice(0, 600))); let fallo; const roto = new Promise((_, n) => fallo = n); roto.catch(() => { }); p.on('pageerror', e => { console.log('ERROR', e.stack); fallo(e); });
  await p.route('https://cdn.jsdelivr.net/npm/three@0.187.0/**', r => r.fulfill({ path: raiz + '/node_modules/three/' + new URL(r.request().url()).pathname.split('three@0.187.0/')[1], contentType: 'text/javascript' })); await p.route('https://fonts.*/**', r => r.abort());
  await p.goto(`http://localhost:${s.address().port}/#depurar`); await Promise.race([roto, p.waitForFunction(() => window.balam?.modo === 'menu', null, { timeout: 60000 })]).catch(async e => { await b.close(); throw e; }); return { p, fin: async () => { await b.close(); s.close(); } };
}
