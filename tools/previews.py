"""Imatges de relleu 3D per a les targetes dels tramos (view{i}.webp + previews).

Mateix format que les originals: 800x388, vista obliqua del relleu, to blau gris amb
corbes de nivell, i el traçat en coordenades d'aquesta imatge dins de [80,720]x[100,326].
Relleu: AWS Terrain Tiles (terrarium). Es genera per als tramos de catalog2.js.
"""
import io, json, math, os, re, time
import numpy as np, requests
from PIL import Image, ImageFilter, ImageEnhance

W, H = 800, 388
BOX = (80, 100, 720, 326)
OFFSET = int(os.environ.get('FIRST_INDEX', '21'))  # tramos anteriors amb imatge pròpia
S = requests.Session(); S.headers['User-Agent'] = 'RALLIURE-previews (github.com/MarcAparicio10/ralliure)'
src = open('catalog2.js', encoding='utf-8').read()
routes = json.loads(src[src.index('extraRoutes.push(...') + 20: src.rindex(')')])
tiles = {}

def tile(z, x, y):
    k = (z, x, y)
    if k not in tiles:
        for attempt in range(3):
            try:
                r = S.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=60)
                r.raise_for_status()
                a = np.asarray(Image.open(io.BytesIO(r.content)).convert('RGB')).astype(np.float64)
                tiles[k] = np.maximum(0, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768)
                break
            except Exception:
                time.sleep(2)
        else:
            tiles[k] = np.zeros((256, 256))
    return tiles[k]

def merc(lat, lon, z):
    n = 2 ** z * 256
    return (lon / 360 + .5) * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n

def sample(z, X, Y):
    """Bilinear heights at global pixel coordinates (arrays)."""
    X = X - .5; Y = Y - .5
    x0 = np.floor(X).astype(int); y0 = np.floor(Y).astype(int); u = X - x0; v = Y - y0
    out = np.zeros(X.shape)
    def get(xx, yy):
        res = np.zeros(X.shape)
        tx, ty = xx // 256, yy // 256
        for key in set(zip(tx.ravel().tolist(), ty.ravel().tolist())):
            m = (tx == key[0]) & (ty == key[1])
            res[m] = tile(z, *key)[yy[m] % 256, xx[m] % 256]
        return res
    return (1 - u) * (1 - v) * get(x0, y0) + u * (1 - v) * get(x0 + 1, y0) + (1 - u) * v * get(x0, y0 + 1) + u * v * get(x0 + 1, y0 + 1)

def render(route):
    lat0 = route['p'][0][0]
    mpp13 = 40075016.7 * math.cos(math.radians(lat0)) / 2 ** 13 / 256  # metres per z13 pixel
    P = np.array([merc(a, b, 13) for a, b in route['p']]) * mpp13       # metres, y down (south)
    c = P.mean(0); Q = P - c
    # Main axis of the route left to right; we look from the near side, tilted.
    w, vec = np.linalg.eigh(np.cov(Q.T)); ax = vec[:, -1]
    ang = math.atan2(ax[1], ax[0])
    R = np.array([[math.cos(ang), math.sin(ang)], [-math.sin(ang), math.cos(ang)]])
    tilt, exag = math.radians(52), 1.6
    ct, st = math.cos(tilt), math.sin(tilt)
    zpts = sample(13, *(np.array([merc(a, b, 13) for a, b in route['p']]).T))
    zmid = float(np.median(zpts))
    rq = Q @ R.T
    def proj(xr, yr, z):
        return xr, yr * ct - (z - zmid) * exag * st
    pu, pv = proj(rq[:, 0], rq[:, 1], zpts)
    s = min((BOX[2] - BOX[0]) / max(1, np.ptp(pu)), (BOX[3] - BOX[1]) / max(1, np.ptp(pv)))
    ou = (BOX[0] + BOX[2]) / 2 - s * (pu.min() + pu.max()) / 2
    ov = (BOX[1] + BOX[3]) / 2 - s * (pv.min() + pv.max()) / 2
    # Level of detail: about one DEM pixel per screen pixel.
    z = int(np.clip(round(13 + math.log2(1 / (s * mpp13))), 10, 13))
    mpp = 40075016.7 * math.cos(math.radians(lat0)) / 2 ** z / 256
    # Screen columns x near-to-far rows on the rotated ground grid.
    cols = np.arange(W)
    xr = (cols - ou) / s
    reach = (H / s) / ct + 3000
    rows = np.linspace((H - ov) / s / ct + 3000, -ov / s / ct - reach, 1000)  # near (south) to far
    buf = np.full(W, float(H)); img = np.zeros((H, W, 3))
    prev = None
    for yr in rows:
        gx = c[0] + xr * R[0, 0] + yr * R[1, 0]; gy = c[1] + xr * R[0, 1] + yr * R[1, 1]
        X = gx / mpp; Y = gy / mpp
        e = sample(z, X, Y)
        ex = sample(z, X + 1, Y) - sample(z, X - 1, Y); ey = sample(z, X, Y + 1) - sample(z, X, Y - 1)
        gxm, gym = ex / (2 * mpp), ey / (2 * mpp)
        sun = np.clip((.57 + .72 * gxm * 2.2 + .6 * gym * 2.2) / np.sqrt(1 + (gxm * 2.2) ** 2 + (gym * 2.2) ** 2), 0, 1)
        v = ov + s * (yr * ct - (e - zmid) * exag * st)
        base = np.array([.075, .1, .127]); lit = np.array([.31, .38, .44])
        col = base + (lit - base) * (sun[:, None] ** 1.7)
        contour = (np.abs(((e + 10) % 20) - 10) < 1.0) & (e > 2)
        col = np.where(contour[:, None], col * .8 + np.array([.32, .4, .46]) * .2, col)
        col = np.where((e <= 1.5)[:, None], np.array([.055, .085, .115]), col)  # sea
        top = np.clip(np.floor(v), 0, H).astype(int)
        for i in np.nonzero(top < buf)[0]:
            img[top[i]:int(buf[i]), i] = col[i]
        buf = np.minimum(buf, top)
    # Fill any pixel left unpainted with the one above it (very steep near ground).
    for y in range(1, H):
        hole = img[y].sum(1) == 0
        img[y][hole] = img[y - 1][hole]
    out = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.9))
    step = max(1, len(pu) // 240)
    pts = [(round(ou + s * u), round(ov + s * v)) for u, v in zip(pu[::step], pv[::step])]
    pts[-1] = (round(ou + s * pu[-1]), round(ov + s * pv[-1]))
    return out, {'min': int(round(zpts.min())), 'max': int(round(zpts.max())), 'path': ' '.join(f'{x},{y}' for x, y in pts)}

meta = []
for k, rt in enumerate(routes):
    t = time.time()
    im, m = render(rt)
    im.save(f'view{OFFSET + k}.webp', 'WEBP', quality=72, method=6)
    meta.append(m)
    print(OFFSET + k, rt['name'], m['min'], m['max'], f'{time.time() - t:.1f}s', flush=True)
os.makedirs('tools/out', exist_ok=True)
json.dump(meta, open('tools/out/previews.json', 'w'), ensure_ascii=False)
