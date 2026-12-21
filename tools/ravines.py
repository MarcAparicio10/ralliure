"""Barrancs i desnivells forts al costat de cada tram.

Fa servir el model digital del terreny LiDAR de 5 m de l'IGN (WCS INSPIRE MDT) i, si no
respon, les rajoles Terrarium (AWS) de 9,5 m. Per a cada punt del traçat (cada 4 m) mira
el perfil transversal a banda i banda des del voral fins a 60 m i marca els trams on el
terreny cau de cop: >= 12 m de caiguda amb pendent >= 37 graus a menys de 25 m del voral.
Nivell 2 (perill alt): >= 30 m de caiguda a menys de 40 m amb trams de >= 45 graus.
Exclou ponts d'OpenStreetMap (sota un pont el terreny també és baix).
Escriu ravines.js i tools/out/ravines.md.
"""
import io, json, math, os, re, sys, time
import numpy as np, requests
from pyproj import Transformer

S = requests.Session(); S.headers['User-Agent'] = 'RALLIURE-barrancs (github.com/MarcAparicio10/ralliure)'
routes = json.load(open('tools/out/all_routes.json'))
WCS = 'https://servicios.idee.es/wcs-inspire/mdt'
CACHE = '/tmp/dem'; os.makedirs(CACHE, exist_ok=True)
STEP = 4.0

def get(url, **kw):
    for i in range(4):
        try:
            r = S.get(url, timeout=90, **kw)
            if r.status_code == 200: return r
            last = f'HTTP {r.status_code}'
        except Exception as ex: last = str(ex)
        time.sleep(3 + 4 * i)
    raise RuntimeError(f'{url[:90]}: {last}')

# ---------- DEM sources ----------
class IGN:
    name = 'IGN MDT LiDAR 5 m'
    def __init__(self):
        caps = get(WCS + '?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCapabilities').text
        ids = re.findall(r'CoverageId>([^<]+)<', caps)
        pick = next((c for c in ids if c.endswith('25831_5')), None) or next((c for c in ids if c.endswith('25830_5')), None)
        if not pick: raise RuntimeError('no 5 m coverage in ' + ', '.join(ids[:20]))
        self.cov = pick; epsg = re.search(r'(258\d\d)', pick).group(1)
        desc = get(WCS + f'?SERVICE=WCS&VERSION=2.0.1&REQUEST=DescribeCoverage&COVERAGEID={pick}').text
        m = re.search(r'axisLabels="([^"]+)"', desc)
        self.axes = (m.group(1).split() if m else ['x', 'y'])[:2]
        self.tr = Transformer.from_crs('EPSG:4326', f'EPSG:{epsg}', always_xy=True)
        self.tiles = {}; self.size = 2000.0
        print('IGN coverage', pick, 'axes', self.axes, flush=True)
    def tile(self, i, j):
        key = (i, j)
        if key in self.tiles: return self.tiles[key]
        path = f'{CACHE}/ign_{self.cov}_{i}_{j}.npz'
        if os.path.exists(path):
            d = np.load(path); t = (d['z'], float(d['x0']), float(d['y1']), float(d['res']))
        else:
            import rasterio
            x0, y0 = i * self.size - 20, j * self.size - 20; x1, y1 = x0 + self.size + 40, y0 + self.size + 40
            a, b = self.axes
            url = (f'{WCS}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID={self.cov}&FORMAT=image/tiff'
                   f'&SUBSET={a}({x0},{x1})&SUBSET={b}({y0},{y1})')
            r = get(url)
            if not r.content[:4] in (b'II*\x00', b'MM\x00*'): raise RuntimeError('WCS no TIFF: ' + r.text[:200])
            with rasterio.MemoryFile(r.content) as mf, mf.open() as ds:
                z = ds.read(1).astype(np.float32); T = ds.transform
                if ds.nodata is not None: z[z == ds.nodata] = np.nan
            z[(z < -50) | (z > 4000)] = np.nan
            t = (z, T.c, T.f, T.a)
            np.savez_compressed(path, z=z, x0=T.c, y1=T.f, res=T.a)
        self.tiles[key] = t
        if len(self.tiles) > 400: self.tiles.pop(next(iter(self.tiles)))
        return t
    def sample(self, lon, lat):
        X, Y = self.tr.transform(lon, lat)
        X = np.asarray(X); Y = np.asarray(Y); out = np.full(X.shape, np.nan, np.float32)
        I = np.floor(X / self.size).astype(int); J = np.floor(Y / self.size).astype(int)
        for key in set(zip(I.ravel().tolist(), J.ravel().tolist())):
            z, x0, y1, res = self.tile(*key)
            sel = (I == key[0]) & (J == key[1])
            c = (X[sel] - x0) / res - .5; r = (y1 - Y[sel]) / res - .5
            out[sel] = bilinear(z, r, c)
        return out

class Terrarium:
    name = 'Terrarium z14 (AWS)'
    Z = 14
    def __init__(self): self.tiles = {}
    def tile(self, x, y):
        key = (x, y)
        if key not in self.tiles:
            from PIL import Image
            path = f'{CACHE}/t{self.Z}_{x}_{y}.png'
            if not os.path.exists(path):
                open(path, 'wb').write(get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{self.Z}/{x}/{y}.png').content)
            a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
            self.tiles[key] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        return self.tiles[key]
    def sample(self, lon, lat):
        n = 2 ** self.Z
        X = (np.asarray(lon) / 360 + .5) * n * 256
        Y = (1 - np.arcsinh(np.tan(np.radians(np.asarray(lat)))) / math.pi) / 2 * n * 256
        out = np.full(X.shape, np.nan, np.float32)
        I = np.floor(X / 256).astype(int); J = np.floor(Y / 256).astype(int)
        for key in set(zip(I.ravel().tolist(), J.ravel().tolist())):
            z = self.tile(*key); sel = (I == key[0]) & (J == key[1])
            out[sel] = bilinear(z, Y[sel] - key[1] * 256 - .5, X[sel] - key[0] * 256 - .5)
        return out

def bilinear(z, r, c):
    h, w = z.shape
    r = np.clip(r, 0, h - 1.001); c = np.clip(c, 0, w - 1.001)
    r0 = r.astype(int); c0 = c.astype(int); fr = r - r0; fc = c - c0
    return (z[r0, c0] * (1 - fr) * (1 - fc) + z[r0 + 1, c0] * fr * (1 - fc) + z[r0, c0 + 1] * (1 - fr) * fc + z[r0 + 1, c0 + 1] * fr * fc)

try:
    dem = IGN(); dem.sample(np.array([1.9]), np.array([41.6]))
except Exception as ex:
    print('IGN WCS no disponible:', ex, flush=True); dem = Terrarium()

# ---------- geometry ----------
LOC = Transformer.from_crs('EPSG:4326', 'EPSG:25831', always_xy=True)
BACK = Transformer.from_crs('EPSG:25831', 'EPSG:4326', always_xy=True)

def overpass(q):
    for url in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'):
        for _ in range(2):
            try:
                r = S.post(url, data={'data': q}, timeout=200)
                if r.status_code == 200: return r.json()
            except Exception: pass
            time.sleep(6)
    return {'elements': []}

def seg_dist(P, A, B):
    """Distance from points P (n,2) to segments A->B (m,2); returns (n,) min."""
    AB = B - A; L = np.maximum((AB ** 2).sum(1), 1e-9)
    best = np.full(len(P), 1e18)
    for k in range(0, len(A), 400):
        a, ab, l = A[k:k + 400], AB[k:k + 400], L[k:k + 400]
        t = np.clip(((P[:, None, :] - a[None]) * ab[None]).sum(2) / l[None], 0, 1)
        d = np.hypot(*(P[:, None, :] - a[None] - t[..., None] * ab[None]).transpose(2, 0, 1))
        best = np.minimum(best, d.min(1))
    return best

def runs(mask):
    out, i, n = [], 0, len(mask)
    while i < n:
        if mask[i]:
            j = i
            while j + 1 < n and mask[j + 1]: j += 1
            out.append([i, j]); i = j + 1
        else: i += 1
    return out

def pbf_bridges():
    """All bridges on roads and tracks in Catalonia, from the Geofabrik extract."""
    import osmium
    path = '/tmp/cataluna.osm.pbf'
    if not os.path.exists(path):
        with S.get('https://download.geofabrik.de/europe/spain/cataluna-latest.osm.pbf', stream=True, timeout=600) as r:
            r.raise_for_status()
            with open(path, 'wb') as f:
                for chunk in r.iter_content(1 << 20): f.write(chunk)
    out = []
    class H(osmium.SimpleHandler):
        def way(self, w):
            t = w.tags
            if 'highway' in t and t.get('bridge', 'no') != 'no':
                try: out.append([(nd.lon, nd.lat) for nd in w.nodes])
                except Exception: pass
    H().apply_file(path, locations=True, idx='flex_mem')
    return out
try:
    BRIDGES = pbf_bridges(); print(len(BRIDGES), 'ponts (OSM)', flush=True)
except Exception as ex:
    print('ponts: extracte no disponible', ex, flush=True); BRIDGES = None
result, report, totals = {}, [], [0, 0]
for r in routes:
    lat = np.array([p[0] for p in r['p']]); lon = np.array([p[1] for p in r['p']])
    X, Y = LOC.transform(lon, lat); X = np.asarray(X); Y = np.asarray(Y)
    seg = np.hypot(np.diff(X), np.diff(Y)); cum = np.concatenate([[0], np.cumsum(seg)]); total = cum[-1]
    if total < 200: continue
    s = np.arange(0, total, STEP)
    x = np.interp(s, cum, X); y = np.interp(s, cum, Y)
    # Tangent smoothed over +-12 m, right-hand normal (UTM y points north).
    k = 3; xs = np.convolve(np.pad(x, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid'); ys = np.convolve(np.pad(y, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')
    tx = np.gradient(xs); ty = np.gradient(ys); L = np.maximum(np.hypot(tx, ty), 1e-6); tx /= L; ty /= L
    nx, ny = ty, -tx
    trail = r['genre'] in ('enduro', 'four')
    half = 2.6 if trail else 3.6
    offs = np.concatenate([np.arange(half + 2, half + 40.1, 2.0), np.arange(half + 44, half + 60.1, 4.0)])
    def sample_xy(px, py):
        lo, la = BACK.transform(px.ravel(), py.ravel())
        return dem.sample(np.asarray(lo), np.asarray(la)).reshape(px.shape)
    try:
        centre = sample_xy(np.stack([x + nx * o for o in (-2, 0, 2)], 1), np.stack([y + ny * o for o in (-2, 0, 2)], 1))
        z0 = np.nanmedian(centre, 1)
        sev, depth = {}, {}
        for side in (1, -1):
            px = x[:, None] + nx[:, None] * offs[None] * side; py = y[:, None] + ny[:, None] * offs[None] * side
            z = sample_xy(px, py)
            drop = z0[:, None] - z; run = offs[None] - half
            # The ground may not climb first (a bank or a hill between the road and the drop).
            climb = np.fmax.accumulate(np.nan_to_num(-drop, nan=0), axis=1)
            ok = climb <= 1.5
            near = run <= 25
            s1 = ((drop >= 12) & (drop / run >= .75) & near & ok).any(1)
            grad = np.diff(np.nan_to_num(drop), axis=1) / np.diff(offs)[None]
            steep45 = np.concatenate([np.zeros((len(z0), 1), bool), grad >= 1.0], 1)
            s2 = ((drop >= 30) & (run <= 40) & ok).any(1) & (steep45 & (run <= 40) & ok).any(1) & s1
            sev[side] = np.where(s2, 2, np.where(s1, 1, 0)); sev[side][np.isnan(z0)] = 0
            depth[side] = np.nanmax(np.where(ok, drop, np.nan), 1)
    except Exception as ex:
        report.append(f'- **{r["name"]}**: ERROR relleu ({ex})'); continue
    # Bridges: the ground under them is low on both sides; that is not a roadside ravine.
    la0, la1, lo0, lo1 = lat.min() - .003, lat.max() + .003, lon.min() - .004, lon.max() + .004
    if BRIDGES is not None:
        geoms = [g for g in BRIDGES if len(g) > 1 and any(la0 <= q[1] <= la1 and lo0 <= q[0] <= lo1 for q in g)]
    else:
        js = overpass(f'[out:json][timeout:120];way["bridge"]["bridge"!="no"]["highway"]({la0},{lo0},{la1},{lo1});out geom;')
        geoms = [[(q['lon'], q['lat']) for q in el.get('geometry') or []] for el in js.get('elements', [])]
    onbridge = np.zeros(len(s), bool)
    for g in geoms:
        if len(g) < 2: continue
        bx, by = LOC.transform([q[0] for q in g], [q[1] for q in g]); B = np.column_stack([bx, by])
        onbridge |= seg_dist(np.column_stack([x, y]), B[:-1], B[1:]) < 9
    near_bridge = np.convolve(onbridge, np.ones(7), 'same') > 0
    segs = []
    for side in (1, -1):
        v = sev[side].copy(); v[near_bridge] = 0
        mask = v > 0
        # Close gaps of <= 16 m, then keep stretches of >= 32 m.
        for a_, b_ in runs(~mask):
            if a_ > 0 and b_ < len(mask) - 1 and b_ - a_ + 1 <= 4: mask[a_:b_ + 1] = True
        for a_, b_ in runs(mask):
            if (b_ - a_) * STEP < 32: continue
            part = v[a_:b_ + 1]; lvl = 2 if (part == 2).mean() >= .25 else 1
            d = float(np.nanmax(depth[side][a_:b_ + 1]))
            segs.append({'s': side, 'a': round(s[a_] / total, 5), 'b': round(min(total, s[b_] + STEP) / total, 5), 'k': lvl, 'd': int(round(d))})
    segs.sort(key=lambda q: q['a'])
    result[r['name']] = segs
    km = sum((q['b'] - q['a']) * total for q in segs) / 1000
    totals[0] += km; totals[1] += total / 1000
    share = km * 1000 / total * 100
    fmt = lambda q: f'{q["a"] * total / 1000:.2f}-{q["b"] * total / 1000:.2f} km {"dreta" if q["s"] > 0 else "esquerra"} {q["d"]} m{" (alt)" if q["k"] == 2 else ""}'
    report.append(f'- **{r["name"]}** ({r["genre"]}, {total / 1000:.1f} km): {len(segs)} trams, {km:.2f} km ({share:.0f}%)' +
                  (', ponts exclosos' if onbridge.any() else '') + ('\n  - ' + '\n  - '.join(fmt(q) for q in segs[:40]) if segs else ''))
    print(report[-1].split('\n')[0], flush=True)
    time.sleep(1)

open('ravines.js', 'w', encoding='utf-8').write(
    f'// Barrancs al costat dels tramos ({dem.name}). Generat per tools/ravines.py.\n'
    '// s: 1 dreta / -1 esquerra en el sentit del traçat; a,b: fracció del recorregut; k: 1 fort, 2 perill alt; d: caiguda (m).\n'
    'const ravines=' + json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
open('tools/out/ravines.md', 'w', encoding='utf-8').write(
    f'# Barrancs\n\nFont del relleu: {dem.name}. Total marcat: {totals[0]:.1f} km de {totals[1]:.0f} km.\n\n' + '\n'.join(report) + '\n')
print(f'DEM: {dem.name}; marcat {totals[0]:.1f} km de {totals[1]:.0f} km')
