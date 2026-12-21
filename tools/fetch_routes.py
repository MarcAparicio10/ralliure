"""Descarrega i revisa tramos nous des d'OpenStreetMap.

Carreteres (cotxe, ral·li, moto): OSRM, perfil de cotxe (ja respecta accés i sentits).
Pistes (enduro, 4x4): BRouter amb un perfil propi que prohibeix corriols i vies amb accés
de motor prohibit; després es tornen a revisar totes les etiquetes de cada tram.
Resultat: tools/out/routes.json i tools/out/report.md
"""
import json, math, time, re, os, sys
import requests

UA = {'User-Agent': 'RALLIURE-route-builder/0.5 (https://github.com/MarcAparicio10/ralliure)'}
S = requests.Session(); S.headers.update(UA)
spec = json.load(open('tools/routes-spec.json', encoding='utf-8'))
os.makedirs('tools/out', exist_ok=True)
cache_file = 'tools/out/geocode.json'
geo_cache = json.load(open(cache_file)) if os.path.exists(cache_file) else {}

def geocode(q):
    if isinstance(q, list):
        return q  # [lat, lon]
    if q in geo_cache:
        return geo_cache[q]
    time.sleep(1.1)
    r = S.get('https://nominatim.openstreetmap.org/search', params={
        'q': q, 'format': 'json', 'limit': 1, 'countrycodes': 'es', 'viewbox': '0.1,43,3.4,40.4', 'bounded': 1})
    r.raise_for_status()
    js = r.json()
    if not js:
        geo_cache[q] = None
        return None
    geo_cache[q] = [round(float(js[0]['lat']), 6), round(float(js[0]['lon']), 6)]
    return geo_cache[q]

def dist(a, b):
    R = 6371000; f = math.radians
    x = (f(b[1]) - f(a[1])) * math.cos(f((a[0] + b[0]) / 2)); y = f(b[0]) - f(a[0])
    return R * math.hypot(x, y)

def osrm(points):
    coords = ';'.join(f'{lon},{lat}' for lat, lon in points)
    r = S.get(f'https://router.project-osrm.org/route/v1/driving/{coords}',
              params={'overview': 'full', 'geometries': 'geojson', 'steps': 'true'}, timeout=60)
    r.raise_for_status(); js = r.json()
    if js.get('code') != 'Ok':
        raise RuntimeError(js.get('code'))
    route = js['routes'][0]
    p = [[round(lat, 6), round(lon, 6)] for lon, lat in route['geometry']['coordinates']]
    refs = {}
    for leg in route['legs']:
        for st in leg['steps']:
            key = st.get('ref') or st.get('name') or '?'
            refs[key] = refs.get(key, 0) + st['distance']
    snap = [round(w.get('distance', 0)) for w in js['waypoints']]
    return p, route['distance'], refs, snap

PROFILE = """---context:global
assign validForCars true
assign validForBikes false
assign validForFoot false
assign processUnusedTags true
assign downhillcost 0
assign downhillcutoff 0
assign uphillcost 0
assign uphillcutoff 0
assign turnInstructionMode 0

---context:way
assign forbidden
  or highway=path|footway|bridleway|cycleway|steps|pedestrian|via_ferrata|construction|proposed|platform|corridor
  or access=no|private
  or motor_vehicle=no|private|forestry|agricultural|delivery|customers|permit
  or vehicle=no|private
  or motorcar=no|private
     motorcycle=no|private

assign costfactor
  if forbidden then 10000
  else if highway=track then ( if tracktype=grade5 then 1.7 else 1.0 )
  else if highway=unclassified|service then 1.6
  else if highway=residential|living_street then 2.2
  else if highway=tertiary|tertiary_link then 2.4
  else if highway=secondary|secondary_link then 2.8
  else if highway=primary|primary_link|trunk|trunk_link then 3.4
  else 10000

assign turncost 0
assign initialcost 0

---context:node
assign initialcost 0
"""
profile_id = None
def brouter_profile():
    global profile_id
    if profile_id:
        return profile_id
    r = S.post('https://brouter.de/brouter/profile', data=PROFILE.encode(), timeout=60)
    r.raise_for_status()
    js = r.json()
    if js.get('error'):
        raise RuntimeError('profile: ' + js['error'])
    profile_id = js['profileid']
    return profile_id

BAD = [('highway', {'path', 'footway', 'bridleway', 'cycleway', 'steps', 'pedestrian', 'via_ferrata'}),
       ('access', {'no', 'private'}),
       ('motor_vehicle', {'no', 'private', 'forestry', 'agricultural', 'delivery', 'customers', 'permit'}),
       ('vehicle', {'no', 'private'}), ('motorcar', {'no', 'private'}), ('motorcycle', {'no', 'private'})]

def brouter(points, profile):
    lonlats = '|'.join(f'{lon},{lat}' for lat, lon in points)
    r = S.get('https://brouter.de/brouter', params={'lonlats': lonlats, 'profile': profile,
              'alternativeidx': 0, 'format': 'geojson'}, timeout=90)
    if r.status_code != 200 or not r.text.startswith('{'):
        raise RuntimeError('brouter: ' + r.text[:200])
    js = r.json(); f = js['features'][0]
    p = [[round(c[1], 6), round(c[0], 6)] for c in f['geometry']['coordinates']]
    msgs = f['properties'].get('messages') or []
    head, rows = msgs[0], msgs[1:]
    iw, idist = head.index('WayTags'), head.index('Distance')
    tags_by = {}; problems = []; track = unpaved = 0; total = 0
    for row in rows:
        d = float(row[idist]); total += d
        tags = dict(t.split('=', 1) for t in row[iw].split() if '=' in t)
        key = ' '.join(f'{k}={v}' for k, v in sorted(tags.items()) if k in ('highway', 'tracktype', 'surface', 'access', 'motor_vehicle'))
        tags_by[key] = tags_by.get(key, 0) + d
        for k, bad in BAD:
            if tags.get(k) in bad:
                problems.append(f"{k}={tags[k]} ({round(d)} m)")
        if tags.get('highway') == 'track':
            track += d
        if tags.get('highway') == 'track' or tags.get('surface') in ('unpaved', 'gravel', 'dirt', 'ground', 'compacted', 'fine_gravel', 'earth', 'grass', 'rock', 'pebblestone', 'mud', 'sand'):
            unpaved += d
    return p, float(f['properties'].get('track-length', total)), tags_by, problems, track, unpaved

results, report = [], ['# Rutes descarregades\n']
for item in spec:
    name = item['name']
    try:
        pts = [geocode(q) for q in item['via']]
        if any(x is None for x in pts):
            missing = [q for q, x in zip(item['via'], pts) if x is None]
            raise RuntimeError('no trobo: ' + ', '.join(map(str, missing)))
        if item['genre'] in ('enduro', 'four'):
            try:
                prof = brouter_profile()
            except Exception as e:
                report.append(f'- perfil propi no disponible ({e}); faig servir moped')
                prof = 'moped'
            p, length, tags_by, problems, track, unpaved = brouter(pts, prof)
            ok = not problems and track / max(1, length) >= .4
            verdict = 'OK' if ok else 'REBUTJAT'
            check = {'profile': prof, 'track_share': round(track / max(1, length), 2), 'unpaved_share': round(unpaved / max(1, length), 2),
                     'problems': sorted(set(problems))[:12], 'tags': {k: round(v) for k, v in sorted(tags_by.items(), key=lambda kv: -kv[1])[:10]}}
        else:
            p, length, refs, snap = osrm(pts)
            expect = item.get('expect') or []
            on = sum(v for k, v in refs.items() if any(e in k for e in expect))
            share = on / max(1, length) if expect else 1
            ok = share >= .6 and max(snap) < 400
            verdict = 'OK' if ok else 'REVISAR'
            check = {'expect_share': round(share, 2), 'snap_m': snap,
                     'refs': {k: round(v) for k, v in sorted(refs.items(), key=lambda kv: -kv[1])[:8]}}
        # Thin points closer than 2 m; keep the end points.
        thin = [p[0]]
        for q in p[1:-1]:
            if dist(thin[-1], q) >= 2:
                thin.append(q)
        thin.append(p[-1])
        results.append({**{k: v for k, v in item.items() if k not in ('via', 'expect')}, 'p': thin,
                        'km': round(length / 1000, 2), 'verdict': verdict, 'check': check})
        report.append(f"- **{name}** ({item['genre']}): {verdict} · {length/1000:.1f} km · {json.dumps(check, ensure_ascii=False)}")
    except Exception as e:
        report.append(f"- **{name}** ({item['genre']}): ERROR {e}")
    json.dump(geo_cache, open(cache_file, 'w'), ensure_ascii=False, indent=0)
    time.sleep(1)

json.dump(results, open('tools/out/routes.json', 'w', encoding='utf-8'), ensure_ascii=False)
open('tools/out/report.md', 'w', encoding='utf-8').write('\n'.join(report) + '\n')
print('\n'.join(report))
