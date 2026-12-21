"""Llocs singulars de cada tram (OpenStreetMap): esglésies, ermites, santuaris, castells,
miradors, cims, colls, refugis, cascades i llacs a prop del traçat. Escriu landmarks.js."""
import json, math, time, re
import requests
S = requests.Session(); S.headers['User-Agent'] = 'RALLIURE-landmarks (github.com/MarcAparicio10/ralliure)'
routes = json.load(open('tools/out/all_routes.json'))

def dist(a, b):
    R = 6371000; f = math.radians
    x = (f(b[1]) - f(a[1])) * math.cos(f((a[0] + b[0]) / 2)); y = f(b[0]) - f(a[0])
    return R * math.hypot(x, y)

def overpass(q):
    for url in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'):
        for _ in range(2):
            try:
                r = S.post(url, data={'data': q}, timeout=700)
                if r.status_code == 200: return r.json()
            except Exception: pass
            time.sleep(8)
    raise RuntimeError('overpass')

def classify(t):
    name = t.get('name', '')
    low = name.lower()
    h, a, tour, nat = t.get('historic'), t.get('amenity'), t.get('tourism'), t.get('natural')
    if a == 'place_of_worship' or h in ('church', 'chapel', 'monastery') or t.get('building') in ('church', 'chapel', 'cathedral'):
        if h == 'monastery' or re.search(r'monestir|monasterio|santuari|santuario|cartoixa', low): return 'sanctuary'
        if re.search(r'ermita|capella|oratori', low) or t.get('building') == 'chapel' or h == 'chapel': return 'chapel'
        return 'church'
    if h in ('castle', 'fort') or re.search(r'^castell|^torre|^torre de', low) and h in ('tower', 'ruins', 'castle'): return 'castle'
    if h in ('ruins', 'archaeological_site'): return 'ruins'
    if tour == 'viewpoint': return 'viewpoint'
    if tour in ('alpine_hut', 'wilderness_hut') or (a == 'shelter' and 'refugi' in low): return 'hut'
    if nat == 'waterfall' or t.get('waterway') == 'waterfall': return 'waterfall'
    if nat == 'peak': return 'peak'
    if t.get('mountain_pass') == 'yes' or nat == 'saddle': return 'pass'
    if nat == 'water': return 'lake'
    if h in ('monument',): return 'monument'
    return None

BASE = {'sanctuary': 10, 'castle': 9, 'waterfall': 7, 'church': 7, 'chapel': 6, 'peak': 6, 'lake': 6, 'viewpoint': 6, 'hut': 5, 'pass': 5, 'ruins': 5, 'monument': 4}
BUILT = ('church', 'chapel', 'sanctuary', 'castle', 'hut')
REACH = {'peak': 1600, 'lake': 500, 'pass': 120}

def along(p, cum, q):
    best = (1e18, 0, 0)
    for i in range(1, len(p)):
        a, b = p[i - 1], p[i]
        kx = 111320 * math.cos(math.radians(a[0])); ky = 110540
        ax, ay = 0, 0; bx, by = (b[1] - a[1]) * kx, (b[0] - a[0]) * ky; qx, qy = (q[1] - a[1]) * kx, (q[0] - a[0]) * ky
        L = bx * bx + by * by
        t = 0 if L == 0 else max(0, min(1, (qx * bx + qy * by) / L))
        d = math.hypot(qx - t * bx, qy - t * by)
        if d < best[0]:
            side = 1 if (bx * qy - by * qx) < 0 else -1
            best = (d, cum[i - 1] + t * (cum[i] - cum[i - 1]), side)
    return best

out, report = {}, []
BUILDINGS = []
# One query for the whole of Catalonia (much faster than one per route), then filter locally.
lat0 = min(p[0] for r in routes for p in r['p']) - .02; lat1 = max(p[0] for r in routes for p in r['p']) + .02
lon0 = min(p[1] for r in routes for p in r['p']) - .03; lon1 = max(p[1] for r in routes for p in r['p']) + .03
bb = f'{lat0},{lon0},{lat1},{lon1}'
q = f'''[out:json][timeout:600][maxsize:1073741824];(
nwr["amenity"="place_of_worship"]["name"]({bb});
nwr["historic"~"^(castle|fort|monastery|church|chapel|ruins|tower|archaeological_site|monument)$"]["name"]({bb});
nwr["tourism"~"^(viewpoint|alpine_hut|wilderness_hut)$"]({bb});
nwr["amenity"="shelter"]["name"~"[Rr]efugi"]({bb});
nwr["natural"~"^(peak|waterfall|saddle)$"]["name"]({bb});
nwr["mountain_pass"="yes"]["name"]({bb});
nwr["natural"="water"]["water"~"^(lake|reservoir)$"]["name"]({bb});
);out center tags;'''
def from_pbf():
    """OpenStreetMap extract of Catalonia (Geofabrik): no dependence on busy Overpass servers."""
    import osmium, os
    path = '/tmp/cataluna.osm.pbf'
    if not os.path.exists(path):
        with S.get('https://download.geofabrik.de/europe/spain/cataluna-latest.osm.pbf', stream=True, timeout=600) as r:
            r.raise_for_status()
            with open(path, 'wb') as f:
                for chunk in r.iter_content(1 << 20): f.write(chunk)
    keep = lambda t: (t.get('amenity') == 'place_of_worship' and 'name' in t) or ('name' in t and t.get('historic') in ('castle','fort','monastery','church','chapel','ruins','tower','archaeological_site','monument')) \
        or t.get('tourism') in ('viewpoint','alpine_hut','wilderness_hut') or (t.get('amenity') == 'shelter' and 'efugi' in t.get('name','')) \
        or ('name' in t and t.get('natural') in ('peak','waterfall','saddle')) or ('name' in t and t.get('mountain_pass') == 'yes') \
        or ('name' in t and t.get('natural') == 'water' and t.get('water') in ('lake','reservoir'))
    out = []
    cells = set()
    for r in routes:
        for la, lo in r['p']:
            ci, cj = int(la * 100), int(lo * 100)
            for di in (-1, 0, 1):
                for dj in (-1, 0, 1): cells.add((ci + di, cj + dj))
    class H(osmium.SimpleHandler):
        def node(self, n):
            t = dict(n.tags)
            if t and keep(t) and lat0 <= n.location.lat <= lat1 and lon0 <= n.location.lon <= lon1:
                out.append({'lat': n.location.lat, 'lon': n.location.lon, 'tags': t})
        def way(self, w):
            t = w.tags
            mine = keep(t) if len(t) else False
            if not mine and 'building' not in t: return
            try: pts = [(nd.lat, nd.lon) for nd in w.nodes]
            except Exception: return
            if len(pts) < 3: return
            la = sum(p[0] for p in pts) / len(pts); lo = sum(p[1] for p in pts) / len(pts)
            if (int(la * 100), int(lo * 100)) not in cells: return
            t = dict(t)
            if 'building' in t: BUILDINGS.append({'lat': la, 'lon': lo, 'tags': t, 'geom': pts})
            if mine: out.append({'center': {'lat': la, 'lon': lo}, 'tags': t, 'geom': pts})
    H().apply_file(path, locations=True, idx='flex_mem')
    return out
try:
    ALL = from_pbf(); print('pbf', flush=True)
except Exception as ex:
    print('pbf failed:', ex, flush=True); ALL = overpass(q).get('elements', [])
print(len(ALL), 'elements', len(BUILDINGS), 'buildings', flush=True)
grid = {}
for b in BUILDINGS: grid.setdefault((int(b['lat'] * 500), int(b['lon'] * 500)), []).append(b)

def local(pts, lat, lon):
    kx = 111320 * math.cos(math.radians(lat)); ky = 110540
    return [((q[1] - lon) * kx, (q[0] - lat) * ky) for q in pts]

def inside(pt, poly):
    x, y = pt; c = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1): c = not c
    return c

def obb(poly):
    """Minimum-area rectangle: (angle of the long side from east, counter-clockwise, degrees; length; width; centre)."""
    best = None
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        a = math.atan2(y2 - y1, x2 - x1); c, s_ = math.cos(a), math.sin(a)
        us = [x * c + y * s_ for x, y in poly]; vs = [-x * s_ + y * c for x, y in poly]
        area = (max(us) - min(us)) * (max(vs) - min(vs))
        if best is None or area < best[0]:
            cu, cv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
            best = (area, a, max(us) - min(us), max(vs) - min(vs), (cu * c - cv * s_, cu * s_ + cv * c))
    _, a, L, W, cen = best
    if W > L: a += math.pi / 2; L, W = W, L
    return math.degrees(a) % 180, L, W, cen

def simplify(poly, n=24):
    while len(poly) > n:
        k = min(range(len(poly)), key=lambda i: abs((poly[i][0] - poly[i - 1][0]) * (poly[(i + 1) % len(poly)][1] - poly[i - 1][1]) - (poly[(i + 1) % len(poly)][0] - poly[i - 1][0]) * (poly[i][1] - poly[i - 1][1])))
        poly = poly[:k] + poly[k + 1:]
    return poly

def footprint(c, el):
    """Real shape of the building from OpenStreetMap: the landmark's own way, or the building that holds its node."""
    geom = el.get('geom')
    if not geom and c['t'] in BUILT + ('ruins',):
        ci, cj = int(c['lat'] * 500), int(c['lon'] * 500); best = None
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for b in grid.get((ci + di, cj + dj), []):
                    poly = local(b['geom'], c['lat'], c['lon'])
                    d = 0 if inside((0, 0), poly) else min(math.hypot(x, y) for x, y in poly)
                    rel = b['tags'].get('building') in ('church', 'chapel', 'cathedral', 'religious', 'castle', 'monastery', 'hut', 'cabin', 'ruins')
                    score = d - (15 if rel else 0)
                    if d <= 25 and (best is None or score < best[0]): best = (score, b)
        if best: el = {**el, 'tags': {**best[1]['tags'], **el['tags']}}; geom = best[1]['geom']
    if not geom: return
    if geom[0] == geom[-1]: geom = geom[:-1]
    poly = local(geom, c['lat'], c['lon'])
    if len(poly) < 3: return
    ang, L, W, cen = obb(poly)
    if L < 3 or L > 220: return
    # Re-centre the landmark on its building.
    kx = 111320 * math.cos(math.radians(c['lat'])); ky = 110540
    c['lat'] = round(c['lat'] + cen[1] / ky, 7); c['lon'] = round(c['lon'] + cen[0] / kx, 7)
    poly = [(x - cen[0], y - cen[1]) for x, y in poly]
    c['o'] = [round(ang, 1), round(L, 1), round(W, 1)]
    c['p'] = [[round(x, 1), round(y, 1)] for x, y in simplify(poly)]
    t = el.get('tags', {})
    try:
        h = float(str(t.get('height', '')).replace('m', '').replace(',', '.').split()[0]) if t.get('height') else None
    except Exception: h = None
    if not h and t.get('building:levels'):
        try: h = float(t['building:levels']) * 3.2
        except Exception: pass
    if h and 2 < h < 80: c['h'] = round(h, 1)
    if t.get('ruins') == 'yes' or t.get('historic') == 'ruins' or t.get('building') == 'ruins': c['r'] = 1
for r in routes:
    p = r['p']
    cum = [0]
    for i in range(1, len(p)): cum.append(cum[-1] + dist(p[i - 1], p[i]))
    s, n = min(x[0] for x in p) - .02, max(x[0] for x in p) + .02
    w, e = min(x[1] for x in p) - .025, max(x[1] for x in p) + .025
    js = {'elements': [el for el in ALL if s <= (el.get('lat') or el.get('center', {}).get('lat', 99)) <= n and w <= (el.get('lon') or el.get('center', {}).get('lon', 99)) <= e]}
    cand = []
    for el in js.get('elements', []):
        t = el.get('tags', {})
        typ = classify(t)
        if not typ: continue
        lat = el.get('lat') or el.get('center', {}).get('lat'); lon = el.get('lon') or el.get('center', {}).get('lon')
        if lat is None: continue
        d, m, side = along(p, cum, (lat, lon))
        far = typ in BUILT and d <= 1200
        if d > REACH.get(typ, 250) and not far: continue
        name = t.get('name') or {'viewpoint': 'Mirador', 'hut': 'Refugi'}.get(typ)
        if not name: continue
        # Generic or numbered names (dry-stone huts, lime kilns...) say nothing to the driver.
        name = re.sub(r'\s*\([^)]*\)\s*', ' ', name).strip()
        if re.search(r'\d', name) or re.match(r'(?i)^(barraca|forn|ru[iï]nes?|caseta|cabana|masia|mas |pou |font )', name) or len(name) < 3: continue
        score = BASE[typ] + (3 if 'wikidata' in t else 0) + (2 if 'wikipedia' in t else 0) - d / REACH.get(typ, 250) * 2
        ele = t.get('ele')
        try: ele = round(float(str(ele).split()[0].replace(',', '.'))) if ele else None
        except Exception: ele = None
        if d > REACH.get(typ, 250): score -= 8   # far building: only if the route has nothing better
        cand.append({'_el': el, 'n': name[:46], 't': typ, 'lat': round(lat, 6), 'lon': round(lon, 6), 'm': round(m), 'd': round(d), 's': side, 'e': ele, '_score': score, '_far': d > REACH.get(typ, 250)})
    cand.sort(key=lambda c: -c['_score'])
    pick, seen = [], set()
    for c in cand:
        key = c['n'].lower()
        if key in seen: continue
        if sum(1 for x in pick if x['t'] == c['t']) >= 2: continue
        if any(abs(x['m'] - c['m']) < 250 and x['t'] == c['t'] for x in pick): continue
        pick.append(c); seen.add(key)
        if len(pick) >= 6: break
    # A far building only when the route has no building of its own nearby; at most one.
    if any(c['t'] in BUILT and not c['_far'] for c in pick): pick = [c for c in pick if not c['_far']]
    else:
        farb = [c for c in pick if c['_far']]
        pick = [c for c in pick if not c['_far']] + farb[:1]
    for c in pick:
        c.pop('_score'); c.pop('_far'); el = c.pop('_el')
        try: footprint(c, el)
        except Exception as ex: print('footprint', c['n'], ex, flush=True)
    pick.sort(key=lambda c: c['m'])
    out[r['name']] = pick
    report.append(f'- **{r["name"]}** ({r["genre"]}): ' + (', '.join(f'{c["n"]} [{c["t"]}] {c["d"]} m' for c in pick) or 'cap'))

open('landmarks.js', 'w', encoding='utf-8').write('// Llocs singulars de cada tram (OpenStreetMap, ODbL). Generat per tools/landmarks.py.\nconst landmarks=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
open('tools/out/landmarks.md', 'w', encoding='utf-8').write('# Llocs singulars\n\n' + '\n'.join(report) + '\n')
print('\n'.join(report))
