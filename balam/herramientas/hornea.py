# Compone las texturas del juego a partir de fotos CC0 de ambientCG (Rock023 y Ground037). Uso: hornea.py <carpeta_fuente> <salida>
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1:3]; S = 2048; rng = np.random.default_rng(5)
def carga(n): a = np.asarray(Image.open(f'{src}/{n}.png').convert('RGBA'), np.float32) / 255; return a
rc, rn, gc, gn = [carga(n) for n in ('rock023_alb_ht', 'rock023_nrm_rgh', 'ground037_alb_ht', 'ground037_nrm_rgh')]
def ruido(per, oc, seed):
    r = np.random.default_rng(seed); o = np.zeros((S, S), np.float32); amp = 1; t = 0
    for _ in range(oc):
        l = r.random((per, per), np.float32); c = np.arange(S) / S * per; i = c.astype(int); f = c - i; f = f * f * (3 - 2 * f); j = (i + 1) % per
        a = l[i][:, i]; b = l[i][:, j]; d = l[j][:, i]; e = l[j][:, j]; fx = f[None]; fy = f[:, None]
        o += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy); t += amp; amp *= .5; per *= 2
    return (o / t).astype(np.float32)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lee(t, u, v):                                   # muestreo bilineal con repetición
    n = t.shape[0]; u = (u % 1) * n; v = (v % 1) * n; x = u.astype(int) % n; y = v.astype(int) % n; fx = (u - np.floor(u))[..., None]; fy = (v - np.floor(v))[..., None]; X = (x + 1) % n; Y = (y + 1) % n
    return (t[y, x] * (1 - fx) + t[y, X] * fx) * (1 - fy) + (t[Y, x] * (1 - fx) + t[Y, X] * fx) * fy
def normal(h, k): dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; return -dx, dy
def guarda(n, c, nx, ny, r):
    l = np.sqrt(nx * nx + ny * ny + 1); N = np.stack([nx / l, ny / l, 1 / l], -1) * .5 + .5
    for a, q, sufijo in ((c, 84, 'c'), (N, 88, 'n'), (np.repeat(r[..., None], 3, -1), 80, 'r')):
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.resize((1024, 1024), Image.LANCZOS).save(f'{out}/{n}_{sufijo}_1k.jpg', quality=q)
        (im if sufijo != 'r' else im.resize((1024, 1024))).save(f'{out}/{n}_{sufijo}.jpg', quality=q)
y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S; a, b = ruido(4, 7, 1), ruido(3, 4, 2)
# Muro: hiladas de sillares; cada bloque toma otro trozo de la foto
FI, CO = 4, 2; U = x + (b - .5) * .016; V = y + (a - .5) * .014; fv = (V * FI) % FI; fi = fv.astype(int) % FI; fu = (U * CO + (fi % 2) * .5) % CO; co = fu.astype(int) % CO
dj = np.minimum(np.minimum(fv - np.floor(fv), 1 - fv + np.floor(fv)) / FI, np.minimum(fu - np.floor(fu), 1 - fu + np.floor(fu)) / CO)
of = rng.random((FI, CO, 3)).astype(np.float32); ou, ov, ot = of[fi, co, 0], of[fi, co, 1], of[fi, co, 2]; k = 1.7
C, Nn = lee(rc, x * k + ou, y * k + ov), lee(rn, x * k + ou, y * k + ov); roto = sm(.52, .72, b) * .01; j = sm(.001, .006 + roto, dj); bisel = sm(0, .02 + roto, dj)
nx, ny = normal(j * .55 + bisel * .35, 26); z = Nn[..., 2] * 2 - 1; nx = nx + (Nn[..., 0] * 2 - 1) / np.maximum(z, .3) * .95; ny = ny + (Nn[..., 1] * 2 - 1) / np.maximum(z, .3) * .95
col = C[..., :3] * (.82 + ot * .36)[..., None] * (.25 + .75 * j)[..., None] * (.72 + .56 * a)[..., None] * np.array([1.06, 1.0, .9]); guarda('muro', col, nx, ny, np.clip(Nn[..., 3] * .5 + .45 + (1 - j) * .1, 0, 1))
# Suelo: losas irregulares con tierra y musgo entre ellas
G = 5; p = rng.random((G, G, 5)).astype(np.float32); u = x * G + (a - .5) * .4; v = y * G + (b - .5) * .4; cu, cv = np.floor(u).astype(int), np.floor(v).astype(int); d1 = np.full((S, S), 9, np.float32); d2 = d1.copy(); q = np.zeros((S, S, 3), np.float32)
for m in (-1, 0, 1):
    for n in (-1, 0, 1):
        P = p[(cv + m) % G, (cu + n) % G]; d = np.hypot(cu + n + .1 + P[..., 0] * .8 - u, cv + m + .1 + P[..., 1] * .8 - v); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); d1 = np.where(c, d, d1); q[c] = P[c][:, 2:]
e = d2 - d1; losa = sm(.03, .1, e); tierra = sm(.5, .62, b * .6 + a * .4); w = losa * (1 - tierra); k = 1.5
C, Nn = lee(rc, x * k * 1. + q[..., 0], y * k + q[..., 1]), lee(rn, x * k + q[..., 0], y * k + q[..., 1]); T, Tn = lee(gc, x * 3, y * 3), lee(gn, x * 3, y * 3); tt = T[..., :3] * np.array([.62, .56, .5]); W = w[..., None]
col = C[..., :3] * (.75 + q[..., 2] * .45)[..., None] * np.array([1.05, 1, .92]) * W + tt * (1 - W); col = col * (.45 + .55 * sm(0, .06, e) * w + .55 * (1 - w) * .8)[..., None] * (.75 + .5 * a)[..., None]
nx, ny = normal(w * .6 + sm(0, .2, e) * .25, 22); M = Nn * W + Tn * (1 - W); nx += (M[..., 0] * 2 - 1) * .8; ny += (M[..., 1] * 2 - 1) * .8; guarda('suelo', col, nx, ny, np.clip(.95 - w * .35 + (a - .5) * .5, .3, 1))
Image.fromarray((gc[..., :3] * 255).astype(np.uint8)).save(f'{out}/hierba_c.jpg', quality=84)
