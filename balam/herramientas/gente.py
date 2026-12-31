# Genera los cuerpos vestidos a partir de la malla base CC0 de MakeHuman (MPFB). Uso: gente.py <src/mpfb/data> <salida.js>
import sys, gzip, json, base64, numpy as np, fast_simplification as fs
D, out = sys.argv[1:3]; V, F, fg, J = [], [], [], {}; g = None
for l in open(D + '/3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f':
        q = [int(x.split('/')[0]) - 1 for x in p[1:]]
        if g.startswith('joint'): J.setdefault(g, set()).update(q)
        else:
            for i in range(1, len(q) - 1): F.append([q[0], q[i], q[i + 1]]); fg.append(g)
V, F, fg = np.array(V), np.array(F), np.array(fg); rig = json.load(open(D + '/rigs/standard/rig.game_engine.json')); rig = rig.get('bones', rig); W = json.load(open(D + '/rigs/standard/weights.game_engine.json'))['weights']
orden = []; 
def mete(p): [(orden.append(k), mete(k)) for k, b in rig.items() if (b['parent'] or None) == p]
mete(None); pes = np.zeros((len(V), len(orden)), np.float32)
for k, v in W.items():
    if k in orden:
        for i, w in v: pes[i, orden.index(k)] = w
def aplica(v, n, k=1):
    for l in gzip.open(f'{D}/targets/macrodetails/{n}.target.gz', 'rt'):
        if l[0] != '#' and l.strip(): p = l.split(); v[int(p[0])] += k * np.array([float(x) for x in p[1:4]])
def normales(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n, f[:, i], c) for i in range(3)]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def cuerpo(sexo, uni, raza, alt=None, pelo='corto'):
    v = V.copy(); [aplica(v, f'{r}-{sexo}-young', k) for r, k in zip(('caucasian', 'african', 'asian'), raza)]; aplica(v, f'universal-{sexo}-young-{uni}')
    if alt: aplica(v, f'height/{sexo}-young-{uni}-{alt[0]}', alt[1])
    huesos = {}
    for k in orden:
        h = rig[k]['head']; c = J.get(h.get('cube_name')); huesos[k] = v[list(c)].mean(0) if c else (v[h['vertex_index']] if 'vertex_index' in h else v[h.get('vertex_indices', [0])].mean(0))
    suelo = v[:13380, 1].min(); v[:, 1] -= suelo
    for k in huesos: huesos[k] = huesos[k] - [0, suelo, 0]
    huesos['Root'] = np.zeros(3); ojo = np.array([v[14598:14670].mean(0), v[14670:14742].mean(0)]); ey, ez, ex = ojo[0, 1], ojo[0, 2], abs(ojo[0, 0]); cuello = huesos['neck_01']; codo = abs(huesos['lowerarm_l'][0]); rod = huesos['calf_l'][1]; tob = huesos['foot_l'][1]; cad = huesos['thigh_l'][1]; boca = v[14992:15128].mean(0)
    cuer, tig = fg == 'body', fg == 'helper-tights'; n = normales(v, F[cuer | tig]); cen = v[F].mean(1); x, y, z = cen.T; partes = []
    def parte(m, reg, tri, lod, d=None, ajuste=None):
        w = v if ajuste is None else ajuste(v.copy(), F[m]); f = F[m]; u, i = np.unique(f, return_inverse=True); f = i.reshape(-1, 3); p = w[u] + (0 if d is None else n[u] * (d(w[u]) if callable(d) else d)); res = []
        for t in (tri, lod):
            if len(f) > t: a, b = fs.simplify(p.astype(np.float32), f.astype(np.int32), target_count=int(t), agg=4)
            else: a, b = p, f
            k = np.array([((p - q) ** 2).sum(1).argmin() for q in a]); s = pes[u[k]]; o = np.argsort(-s, 1)[:, :4]; ws = np.take_along_axis(s, o, 1); ws /= np.maximum(ws.sum(1, keepdims=True), 1e-6); r = reg(w[u[k]]) if callable(reg) else np.full(len(a), reg); res.append((a, b, normales(a, b), o, ws, r))
        partes.append(res)
    def orilla(f):                                  # vértices del borde de un trozo de malla
        e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); return np.unique(u[c == 1])
    hom, cd = huesos['upperarm_l'], huesos['lowerarm_l']; dbr = (cd - hom) / np.linalg.norm(cd - hom); tm = np.linalg.norm(cd - hom) * .8
    def recto(w, f):                                # endereza dobladillo y mangas
        b = orilla(f); q = w[b]; baj = (q[:, 1] < cad + 1.2) & (np.abs(q[:, 0]) < 2.6); w[b[baj], 1] = cad + .12
        for s in (1, -1):
            k = b[(q[:, 0] * s > hom[0] + .4) & ~baj]; D2 = dbr * [s, 1, 1]; t = (w[k] - hom * [s, 1, 1]) @ D2; w[k] += (tm - t)[:, None] * D2
        return w
    def trenza():                                   # moño y trenza a la espalda, sujetos a cabeza y pecho
        cb = v[:13380]; nuca = cb[(cb[:, 1] > ey - .1) & (cb[:, 1] < ey + .1) & (np.abs(cb[:, 0]) < .3), 2].min(); esp = lambda h: cb[(np.abs(cb[:, 1] - h) < .25) & (np.abs(cb[:, 0]) < .3), 2].min(); lod = []
        for na, nb, M in ((12, 8, 14), (6, 4, 7)):
            A, B = [], []
            for i in range(M):
                t = i / (M - 1); h = ey + .35 - t * 3.7; r = (.36 if i == 0 else .25 * (1 - .3 * t)) * (1.25 if M == 7 else 1); lado = .07 * (-1) ** i * (i > 0); fondo = min(nuca + .05 if h > cuello[1] + .3 else 99, esp(h) - .2); o0 = sum(len(q) for q in A)
                P = np.array([[np.cos(a) * np.sin(b), np.cos(b) * 1.15, np.sin(a) * np.sin(b)] for b in np.linspace(0, np.pi, nb + 1) for a in np.linspace(0, 2 * np.pi, na, endpoint=False)]) * r + [lado, h, fondo]; A.append(P); L = lambda b, a: o0 + b * na + a % na
                B += [[L(b, a), L(b, a + 1), L(b + 1, a)] for b in range(nb) for a in range(na)] + [[L(b, a + 1), L(b + 1, a + 1), L(b + 1, a)] for b in range(nb) for a in range(na)]
            A, B = np.concatenate(A), np.array(B); k = np.clip((A[:, 1] - cuello[1]) / .9, 0, 1); o = np.zeros((len(A), 4), int); o[:, 0], o[:, 1] = orden.index('head'), orden.index('spine_03'); w = np.zeros((len(A), 4)); w[:, 0], w[:, 1] = k, 1 - k; lod.append((A, B, normales(A, B), o, w, np.full(len(A), 9)))
        partes.append(lod)
    fr = lambda q: (q[:, 2] > ez - .25)
    cara = 0
    cab = cuer & (y > cuello[1] - .75) & (np.abs(x) < 1.5) & ((y > cuello[1] + .1) | (z > cuello[2]))
    parte(cab, cara, 5200, 750); mano = cuer & (np.abs(x) > codo - .5) & (y > cad - 3)
    parte(mano & (x > 0), 0, 1300, 160); parte(mano & (x < 0), 0, 1300, 160)
    brazo = np.abs(x) > codo - .1; pie = y < tob + 1.1; ropa = tig & ~(brazo & (y > cad - 2))
    cint = cad + .55; parte(ropa & (y > cint - .5) & (y < cuello[1] + .12 + .5 * (z < cuello[2])), lambda q: np.where(q[:, 1] < cint - .1, 1, 1), 1900, 260, lambda q: (.1 + .1 * np.clip((cuello[1] - .8 - q[:, 1]) / 2, 0, 1) + .05 * np.sin(q[:, 1] * 5 + q[:, 0] * 3) * (np.abs(q[:, 0]) < 3))[:, None], recto)
    parte(ropa & (y <= cint) & (y > tob + .6), lambda q: np.where(q[:, 1] > cint - .35, 4, 2), 1700, 240, lambda q: (.07 + .05 * np.sin(q[:, 1] * 4) * (q[:, 1] < rod + 1))[:, None]); parte(ropa & pie, 3, 700, 110, .13)
    for o in ('helper-l-eye', 'helper-r-eye'): parte(fg == o, lambda q: np.where(q[:, 2] > np.sort(q[:, 2])[-1] - .035, 6, 5), 200, 24)
    ax = np.abs(x); linea = np.where(z > ez - .55, ey + .62, np.where(z > ez - 1.25, ey + .15 + .25 * (z > ez - .9), ey - .75)); oreja = (ax > ex * 2.15) & (y < ey + .3) & (z > ez - 1.5)
    if pelo != 'nada': parte(cab & (y > linea) & ~oreja, 9, 1100, 160, lambda q: (.07 + .13 * np.clip((q[:, 1] - ey) / 1.1, 0, 1) + .05 * np.sin(q[:, 0] * 14) * np.sin(q[:, 2] * 11 + q[:, 1] * 8))[:, None])
    if pelo == 'largo':
        n2 = normales(v, F[fg == 'helper-hair']); n[18722:19150] = n2[18722:19150]; pes[18722:19150] = 0; pes[18722:19150, orden.index('head')] = 1; parte((fg == 'helper-hair') & (y > ey + .75), 9, 500, 120, -.05); trenza()
    lods = []
    for L in (0, 1):
        o = 0; A = [[] for _ in range(6)]
        for r in partes: a, b, c, d, e, f = r[L]; [A[i].append(q) for i, q in enumerate((a, b + o, c, d, e, f))]; o += len(a)
        a, b, c, d, e, f = [np.concatenate(q) for q in A]; e = np.round(e * 255).astype(int); e[:, 0] += 255 - e.sum(1); b64 = lambda q, t: base64.b64encode(q.astype(t).tobytes()).decode()
        lods.append({'n': len(a), 'p': b64(np.round(a * 1000), '<i2'), 'i': b64(b, '<u2'), 'm': b64(np.round(c * 127), 'i1'), 'h': b64(d, 'u1'), 'w': b64(e, 'u1'), 'r': b64(f, 'u1')}); print(pelo, uni, 'LOD', L, 'vértices', len(a), 'triángulos', len(b))
    print('  altura m', round(v[:13380, 1].max() / 10, 2)); return {'cara': [round(float(q) / 10, 4) for q in (ex, ey, ez, boca[1], boca[2])], 'huesos': [[k, orden.index(rig[k]['parent']) if rig[k]['parent'] else -1, *np.round((huesos[k]) / 10, 4).tolist()] for k in orden], 'lods': lods}
R = {'medio': cuerpo('male', 'averagemuscle-averageweight', (.4, .25, .35)), 'fuerte': cuerpo('male', 'maxmuscle-averageweight', (.35, .5, .15), ('maxheight', .25), 'nada'), 'flaco': cuerpo('male', 'minmuscle-minweight', (.3, .1, .6), ('minheight', .25)), 'ancho': cuerpo('male', 'averagemuscle-maxweight', (.6, .3, .1)), 'mujer': cuerpo('female', 'averagemuscle-averageweight', (.4, .25, .35), None, 'largo')}
open(out, 'w').write('export default ' + json.dumps(R, separators=(',', ':')))
