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
ALL = overpass(q).get('elements', [])
print(len(ALL), 'elements', flush=True)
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
        if d > REACH.get(typ, 250): continue
        name = t.get('name') or {'viewpoint': 'Mirador', 'hut': 'Refugi'}.get(typ)
        if not name: continue
        score = BASE[typ] + (3 if 'wikidata' in t else 0) + (2 if 'wikipedia' in t else 0) - d / REACH.get(typ, 250) * 2
        ele = t.get('ele')
        try: ele = round(float(str(ele).split()[0].replace(',', '.'))) if ele else None
        except Exception: ele = None
        cand.append({'n': name[:46], 't': typ, 'lat': round(lat, 6), 'lon': round(lon, 6), 'm': round(m), 'd': round(d), 's': side, 'e': ele, '_score': score})
    cand.sort(key=lambda c: -c['_score'])
    pick, seen = [], set()
    for c in cand:
        key = c['n'].lower()
        if key in seen: continue
        if sum(1 for x in pick if x['t'] == c['t']) >= 2: continue
        if any(abs(x['m'] - c['m']) < 250 and x['t'] == c['t'] for x in pick): continue
        pick.append(c); seen.add(key)
        if len(pick) >= 6: break
    for c in pick: c.pop('_score')
    pick.sort(key=lambda c: c['m'])
    out[r['name']] = pick
    report.append(f'- **{r["name"]}** ({r["genre"]}): ' + (', '.join(f'{c["n"]} [{c["t"]}] {c["d"]} m' for c in pick) or 'cap'))

open('landmarks.js', 'w', encoding='utf-8').write('// Llocs singulars de cada tram (OpenStreetMap, ODbL). Generat per tools/landmarks.py.\nconst landmarks=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
open('tools/out/landmarks.md', 'w', encoding='utf-8').write('# Llocs singulars\n\n' + '\n'.join(report) + '\n')
print('\n'.join(report))
