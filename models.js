// Maquetes 3D dels llocs singulars de cada tram (esglésies, ermites, santuaris, castells,
// refugis, cims, miradors). Es construeixen amb la forma i l'orientació reals de l'edifici
// a OpenStreetMap (landmarks.js: o = [angle, llarg, ample], p = planta, h = alçada, r = ruïna)
// i es dibuixen a la GPU amb el relleu, de manera que el terreny les amaga quan cal.
// Sortida: Float32Array de triangles, 10 valors per vèrtex: x, y (món), z (m), normal (x est,
// y sud, z amunt), color i material.
const sightModels = (() => {
 const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
 const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296 }
 // Material in the colour: 0 plain, 1 stone masonry, 2 roof tiles, 3 opening (dark), 4 wood.
 const M = (c, mat) => { c = c.slice(); c.mat = mat; return c }
 const dark = M([.1, .085, .075], 3), wood = M([.45, .32, .21], 4)
 const tint = (c, k) => { const t = c.map(v => v * k); t.mat = c.mat; return t }

 // One landmark: local frame with s along the building (towards east), t across (north), u up.
 function maker(out, q, X, Y, G, angle, unit) {
  const ce = Math.cos(angle), sn = Math.sin(angle)
  const enu = (s, t) => [s * ce - t * sn, s * sn + t * ce]
  let centre = [0, 0, 0]
  function vertex(p, n, c) {
   const [e, nn] = enu(p[0], p[1])
   const ao = .72 + .28 * clamp((p[2] + .5) / 5, 0, 1)
   const a = c.mat === 3 ? 1 : ao
   out.push(X + e / unit, Y - nn / unit, G + p[2], n[0], -n[1], n[2], c[0] * a, c[1] * a, c[2] * a, c.mat || 0)
  }
  // Polygon (3 or 4 corners) with its normal turned away from the part's centre.
  function face(pts, c, flat) {
   const [a, b, d] = [pts[0], pts[1], pts[pts.length - 1]]
   const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
   let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
   const l = Math.hypot(...n) || 1; n = n.map(x => x / l)
   const m = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0])
   if (n[0] * (m[0] - centre[0]) + n[1] * (m[1] - centre[1]) + n[2] * (m[2] - centre[2]) < 0) n = n.map(x => -x)
   const [ne, nn] = enu(n[0], n[1]), N = [ne, nn, n[2]]
   const col = flat ? c : c
   for (let i = 1; i + 1 < pts.length; i++) { vertex(pts[0], N, col); vertex(pts[i], N, col); vertex(pts[i + 1], N, col) }
  }
  const within = (c, f) => { const keep = centre; centre = c; f(); centre = keep }
  // Box from s0..s1, t0..t1, u0..u1 (no bottom).
  function box(s0, s1, t0, t1, u0, u1, c) {
   within([(s0 + s1) / 2, (t0 + t1) / 2, (u0 + u1) / 2], () => {
    face([[s0, t0, u0], [s1, t0, u0], [s1, t0, u1], [s0, t0, u1]], c)
    face([[s1, t1, u0], [s0, t1, u0], [s0, t1, u1], [s1, t1, u1]], c)
    face([[s0, t1, u0], [s0, t0, u0], [s0, t0, u1], [s0, t1, u1]], c)
    face([[s1, t0, u0], [s1, t1, u0], [s1, t1, u1], [s1, t0, u1]], c)
    face([[s0, t0, u1], [s1, t0, u1], [s1, t1, u1], [s0, t1, u1]], c)
   })
  }
  // Pitched roof along s with gable walls at both ends.
  function gable(s0, s1, t0, t1, u, rise, roof, wall, over = .35) {
   const tm = (t0 + t1) / 2, top = u + rise
   within([(s0 + s1) / 2, tm, u - 1], () => {
    face([[s0 - over, t0 - over, u - over * rise / ((t1 - t0) / 2)], [s1 + over, t0 - over, u - over * rise / ((t1 - t0) / 2)], [s1 + over, tm, top], [s0 - over, tm, top]], roof)
    face([[s1 + over, t1 + over, u - over * rise / ((t1 - t0) / 2)], [s0 - over, t1 + over, u - over * rise / ((t1 - t0) / 2)], [s0 - over, tm, top], [s1 + over, tm, top]], roof)
    face([[s0, t0, u], [s0, t1, u], [s0, tm, top]], wall)
    face([[s1, t1, u], [s1, t0, u], [s1, tm, top]], wall)
   })
  }
  function pyramid(s0, s1, t0, t1, u, rise, c, over = .25) {
   const sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, apex = [sm, tm, u + rise]
   const k = [[s0 - over, t0 - over], [s1 + over, t0 - over], [s1 + over, t1 + over], [s0 - over, t1 + over]]
   within([sm, tm, u - 1], () => { for (let i = 0; i < 4; i++) face([[...k[i], u - .1], [...k[(i + 1) % 4], u - .1], apex], c) })
  }
  // Round wall, a0..a1 radians around (cs, ct), and its conical roof.
  function drum(cs, ct, r, u0, u1, c, a0 = 0, a1 = Math.PI * 2, seg = 14) {
   within([cs, ct, (u0 + u1) / 2], () => {
    for (let i = 0; i < seg; i++) {
     const x = a0 + (a1 - a0) * i / seg, y = a0 + (a1 - a0) * (i + 1) / seg
     face([[cs + r * Math.cos(x), ct + r * Math.sin(x), u0], [cs + r * Math.cos(y), ct + r * Math.sin(y), u0], [cs + r * Math.cos(y), ct + r * Math.sin(y), u1], [cs + r * Math.cos(x), ct + r * Math.sin(x), u1]], c)
    }
   })
  }
  function cone(cs, ct, r, u, rise, c, a0 = 0, a1 = Math.PI * 2, seg = 14) {
   within([cs, ct, u - 2], () => {
    for (let i = 0; i < seg; i++) {
     const x = a0 + (a1 - a0) * i / seg, y = a0 + (a1 - a0) * (i + 1) / seg
     face([[cs + r * Math.cos(x), ct + r * Math.sin(x), u], [cs + r * Math.cos(y), ct + r * Math.sin(y), u], [cs, ct, u + rise]], c)
    }
   })
  }
  // Straight wall of a given thickness from p to q (inner side on the left), optional merlons.
  function wallRun(p, q, thick, u0, u1, c, merlons) {
   const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy)
   if (L < .3) return
   const ix = -dy / L * thick, iy = dx / L * thick
   const P = [p, q, [q[0] + ix, q[1] + iy], [p[0] + ix, p[1] + iy]]
   within([(p[0] + q[0] + ix) / 2, (p[1] + q[1] + iy) / 2, (u0 + u1) / 2], () => {
    for (let i = 0; i < 4; i++) face([[...P[i], u0], [...P[(i + 1) % 4], u0], [...P[(i + 1) % 4], u1], [...P[i], u1]], c)
    face(P.map(k => [...k, u1]), c)
   })
   if (merlons) for (let d = .4; d + .8 < L; d += 1.7) {
    const a = d / L, b = (d + .85) / L
    const m = [[p[0] + dx * a, p[1] + dy * a], [p[0] + dx * b, p[1] + dy * b]]
    const M = [m[0], m[1], [m[1][0] + ix, m[1][1] + iy], [m[0][0] + ix, m[0][1] + iy]]
    within([(m[0][0] + m[1][0] + ix) / 2, (m[0][1] + m[1][1] + iy) / 2, u1 + .5], () => {
     for (let i = 0; i < 4; i++) face([[...M[i], u1], [...M[(i + 1) % 4], u1], [...M[(i + 1) % 4], u1 + .95], [...M[i], u1 + .95]], c)
     face(M.map(k => [...k, u1 + .95]), c)
    })
   }
  }
  return {box, gable, pyramid, drum, cone, wallRun, face}
 }

 const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0) / 2

 function church(m, q, kind, high, k) {
  const chapel = kind === 'chapel', big = kind === 'sanctuary'
  let L = q.o ? q.o[1] : chapel ? 13 : big ? 34 : 22, W = q.o ? q.o[2] : chapel ? 6.5 : big ? 15 : 9.5
  L = clamp(L, chapel ? 7 : 11, big ? 70 : 56); W = clamp(W, chapel ? 4.5 : 6, big ? 32 : 24)
  const Wn = Math.min(W * .94, L * .46, big ? 16 : 13), hw = Wn / 2
  const wall = q.h ? clamp(q.h * .6, chapel ? 3.6 : 5, 15) : clamp(Wn * .78, chapel ? 3.8 : 5.5, big ? 14 : 11)
  const stone = M(tint([.78, .71, .6], .94 + .12 * k), 1), roof = high ? M([.27, .28, .3], 2) : M(tint([.66, .36, .24], .95 + .1 * k), 2)
  const rise = Wn * .27
  const ra = Wn * .42, s0 = -L / 2, sEnd = L / 2 - ra * .95
  // Nave
  m.box(s0, sEnd, -hw, hw, -6, wall, stone)
  m.gable(s0, sEnd, -hw, hw, wall, rise, roof, stone)
  // Apse to the east with half-cone roof
  m.drum(sEnd, 0, ra, -6, wall * .82, stone, -Math.PI / 2, Math.PI / 2, 10)
  m.cone(sEnd, 0, ra + .25, wall * .82, ra * .42, roof, -Math.PI / 2, Math.PI / 2, 10)
  // West front: door and ocular window; side window slits
  m.box(s0 - .14, s0 + .02, -.85, .85, 0, chapel ? 2.3 : 2.9, dark)
  m.box(s0 - .14, s0 + .02, -.5, .5, wall * .72, wall * .72 + 1, dark)
  for (let s = s0 + 3.5; s < sEnd - 1.5; s += 4.6) for (const t of [-hw - .08, hw - .02]) m.box(s - .25, s + .25, t, t + .1, wall * .5, wall * .5 + 1.5, dark)
  if (chapel) {
   // Bell gable (espadanya) over the west front
   const b = Math.max(1.1, hw * .55), top = wall + rise + 2.8
   m.box(s0, s0 + .6, -b, -b + .55, wall, top, stone); m.box(s0, s0 + .6, b - .55, b, wall, top, stone)
   m.box(s0, s0 + .6, -b, b, top - .7, top, stone)
   m.box(s0, s0 + .6, -b, b, wall, wall + rise + .9, stone)
   m.box(s0 + .2, s0 + .4, -.35, .35, wall + rise + 1.1, top - .9, dark)
   return
  }
  // Bell tower at the west end, on the south side
  const ts = clamp(Wn * .62, 3.6, 8), th = clamp(Math.max(wall * 2.1, wall + rise + 7) * (big ? 1.15 : 1), 12, 38)
  const ss = s0 + ts / 2 - .6, tt = -hw + ts * .32
  const a0 = ss - ts / 2, a1 = ss + ts / 2, b0 = tt - ts / 2, b1 = tt + ts / 2, belfry = th - 3.6, p = ts * .2
  m.box(a0, a1, b0, b1, -6, belfry, stone)
  for (const [x0, y0] of [[a0, b0], [a1 - p, b0], [a0, b1 - p], [a1 - p, b1 - p]]) m.box(x0, x0 + p, y0, y0 + p, belfry, th, stone)
  m.box(a0 + p * .6, a1 - p * .6, b0 + p * .6, b1 - p * .6, belfry, th, dark)
  // Twin openings: a slim column in the middle of each face, and a sill band.
  const sm = (a0 + a1) / 2, tm = (b0 + b1) / 2, c = p * .38
  m.box(sm - c / 2, sm + c / 2, b0, b0 + c, belfry, th, stone); m.box(sm - c / 2, sm + c / 2, b1 - c, b1, belfry, th, stone)
  m.box(a0, a0 + c, tm - c / 2, tm + c / 2, belfry, th, stone); m.box(a1 - c, a1, tm - c / 2, tm + c / 2, belfry, th, stone)
  m.box(a0 - .1, a1 + .1, b0 - .1, b1 + .1, belfry - .35, belfry, stone)
  m.box(a0 - .15, a1 + .15, b0 - .15, b1 + .15, th, th + .55, stone)
  m.pyramid(a0, a1, b0, b1, th + .55, ts * .34, roof)
  // Monastery wing of a sanctuary
  if (big) {
   const w2 = clamp(W - Wn - 1, 7, 13), t0 = hw + .4
   m.box(s0 + 2, sEnd - 2, t0, t0 + w2, -6, wall * .8, tint(stone, 1.03))
   m.gable(s0 + 2, sEnd - 2, t0, t0 + w2, wall * .8, w2 * .26, roof, tint(stone, 1.03))
   for (let s = s0 + 4; s < sEnd - 3; s += 3.4) m.box(s - .35, s + .35, t0 + w2 - .02, t0 + w2 + .1, wall * .45, wall * .45 + 1.2, dark)
  }
 }

 function castle(m, q, k) {
  const ruin = q.r || /restes|ru[iï]n|runa/i.test(q.n)
  const stone = M(tint(ruin ? [.64, .6, .53] : [.74, .68, .57], .95 + .1 * k), 1)
  let poly = q.p && q.p.length >= 3 ? q.p.map(p => [p[0], p[1]]) : null
  const L = q.o ? q.o[1] : 24
  // Polygon in the frame (s east, t north) is the ENU footprint itself; the maker rotates by 0.
  if (!poly) poly = [[-12, -12], [12, -12], [12, 12], [-12, 12]]
  if (area(poly) < 0) poly.reverse()
  const rnd = (i, a, b) => a + (b - a) * hash(q.n + i)
  if (L < 16) {
   // A single keep: the footprint raised as a tower.
   const H = ruin ? rnd(0, 6, 10) : clamp(L * 1.3, 12, 22)
   for (let i = 0; i < poly.length; i++) m.wallRun(poly[i], poly[(i + 1) % poly.length], 1.6, -6, ruin ? H * rnd(i, .55, 1) : H, stone, !ruin)
   const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0])
   if (!ruin) m.box(c[0] - L * .3, c[0] + L * .3, c[1] - L * .3, c[1] + L * .3, H - 2, H - .3, tint(stone, .7))
   return
  }
  // Curtain walls following the real outline, towers at the sharpest corners, a keep inside.
  const H = ruin ? 5 : 8
  for (let i = 0; i < poly.length; i++) {
   const p = poly[i], r = poly[(i + 1) % poly.length]
   if (ruin) {
    const n = Math.max(1, Math.round(Math.hypot(r[0] - p[0], r[1] - p[1]) / 6))
    for (let j = 0; j < n; j++) {
     if (hash(q.n + i + '-' + j) < .25) continue
     const a = j / n, b = (j + .92) / n
     m.wallRun([p[0] + (r[0] - p[0]) * a, p[1] + (r[1] - p[1]) * a], [p[0] + (r[0] - p[0]) * b, p[1] + (r[1] - p[1]) * b], 1.3, -6, rnd(i * 7 + j, 1.8, H), stone, false)
    }
   } else m.wallRun(p, r, 1.5, -6, H, stone, true)
  }
  const turns = poly.map((p, i) => {
   const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length]
   const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]]
   return [Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])), i]
  }).sort((x, y) => y[0] - x[0]).slice(0, 5)
  for (const [turn, i] of turns) if (turn > .5) {
   const [s, t] = poly[i], h = ruin ? rnd(i + 30, 4, 9) : 12
   m.drum(s, t, 2.7, -6, h, stone, 0, Math.PI * 2, 12)
   if (!ruin) { m.drum(s, t, 3.05, h - .1, h + .9, stone, 0, Math.PI * 2, 12); m.cone(s, t, 3.2, h + .9, .01, tint(stone, .8), 0, Math.PI * 2, 12) }
  }
  const c = poly.reduce((s, p) => [s[0] + p[0] / poly.length, s[1] + p[1] / poly.length], [0, 0]), ks = clamp(L * .2, 6, 11), kh = ruin ? 10 : 20
  m.box(c[0] - ks / 2, c[0] + ks / 2, c[1] - ks / 2, c[1] + ks / 2, -6, kh, stone)
  if (!ruin) for (const [p, r] of [[[c[0] - ks / 2, c[1] - ks / 2], [c[0] + ks / 2, c[1] - ks / 2]], [[c[0] + ks / 2, c[1] - ks / 2], [c[0] + ks / 2, c[1] + ks / 2]], [[c[0] + ks / 2, c[1] + ks / 2], [c[0] - ks / 2, c[1] + ks / 2]], [[c[0] - ks / 2, c[1] + ks / 2], [c[0] - ks / 2, c[1] - ks / 2]]]) m.wallRun(p, r, .7, kh, kh + .01, stone, true)
 }

 function hut(m, q, k) {
  const L = clamp(q.o ? q.o[1] : 9, 5, 16), W = clamp(q.o ? q.o[2] : 6.5, 4, 10)
  const stone = M(tint([.64, .62, .58], .95 + .1 * k), 1), roof = k > .5 ? M([.58, .2, .15], 0) : M([.34, .37, .39], 0)
  m.box(-L / 2, L / 2, -W / 2, W / 2, -6, 2.7, stone)
  m.gable(-L / 2, L / 2, -W / 2, W / 2, 2.7, W * .32, roof, stone, .45)
  m.box(-L / 2 - .1, -L / 2 + .02, -.5, .5, 0, 2, wood)
  for (const s of [-L / 4, L / 4]) m.box(s - .4, s + .4, -W / 2 - .1, -W / 2 + .02, 1.1, 1.9, dark)
 }

 function ruins(m, q, k) {
  const stone = M(tint([.62, .59, .52], .95 + .1 * k), 1)
  if (/dolmen/i.test(q.n)) {
   m.box(-1.6, 1.6, -1.1, -.8, -1, 1.4, stone); m.box(-1.6, 1.6, .8, 1.1, -1, 1.4, stone); m.box(1.3, 1.6, -.8, .8, -1, 1.4, stone)
   m.box(-2, 2, -1.5, 1.5, 1.4, 1.85, tint(stone, .9))
   return
  }
  let poly = q.p && q.p.length >= 3 ? q.p.map(p => [p[0], p[1]]) : [[-6, -4], [6, -4], [6, 4], [-6, 4]]
  if (area(poly) < 0) poly.reverse()
  for (let i = 0; i < poly.length; i++) {
   if (hash(q.n + i) < .3) continue
   const p = poly[i], r = poly[(i + 1) % poly.length]
   m.wallRun(p, [p[0] + (r[0] - p[0]) * .85, p[1] + (r[1] - p[1]) * .85], .8, -2, 1 + 2.5 * hash(q.n + 'h' + i), stone, false)
  }
 }

 function peak(m) {
  // Geodesic vertex (concrete pillar on a base) and a cairn beside it.
  m.box(-.65, .65, -.65, .65, -1, .35, [.72, .71, .68])
  m.drum(0, 0, .3, .35, 1.6, [.9, .9, .88], 0, Math.PI * 2, 10)
  m.cone(0, 0, .3, 1.6, .12, [.9, .9, .88], 0, Math.PI * 2, 10)
  m.cone(2.1, .6, 1.35, -.4, 1.4, [.5, .48, .44], 0, Math.PI * 2, 9)
 }

 function viewpoint(m) {
  m.box(-1.8, 1.8, -1.1, 1.1, -1, .18, wood)
  for (const s of [-1.75, 1.65]) for (const t of [-1.05, .95]) m.box(s, s + .1, t, t + .1, .18, 1.15, wood)
  m.box(-1.8, 1.8, .95, 1.05, 1.05, 1.15, wood); m.box(-1.8, -1.7, -1.05, 1.05, 1.05, 1.15, wood); m.box(1.7, 1.8, -1.05, 1.05, 1.05, 1.15, wood)
 }

 return function build(list, {xy, height, unit}) {
  const out = []
  for (const q of list) {
   const kind = q.t
   if (!['church', 'chapel', 'sanctuary', 'castle', 'hut', 'ruins', 'peak', 'viewpoint'].includes(kind)) continue
   const [X, Y] = q.x === undefined ? xy([q.lat, q.lon]) : [q.x, q.y], k = hash(q.n)
   // Footprint corners on the ground: sit on the mean height, walls go below the lowest point.
   const R = q.o ? Math.max(3, q.o[1] / 2) : 8
   const hs = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].map(([e, n]) => height(X + e / unit, Y - n / unit))
   const G = kind === 'peak' || kind === 'viewpoint' ? Math.max(...hs.slice(0, 1)) : hs.reduce((s, v) => s + v, 0) / hs.length
   let angle = q.o ? q.o[0] * Math.PI / 180 : 0
   // Churches face west: the frame's +s must point east.
   if (Math.cos(angle) < 0) angle += Math.PI
   const polyFrame = kind === 'castle' || kind === 'ruins'
   const before = out.length
   const m = maker(out, q, X, Y, G, polyFrame ? 0 : angle, unit)
   if (kind === 'church' || kind === 'chapel' || kind === 'sanctuary') church(m, q, kind, G > 1000, k)
   else if (kind === 'castle') castle(m, q, k)
   else if (kind === 'hut') hut(m, q, k)
   else if (kind === 'ruins') ruins(m, q, k)
   else if (kind === 'peak') peak(m)
   else viewpoint(m)
   let top = 0
   for (let i = before + 2; i < out.length; i += 10) top = Math.max(top, out[i] - G)
   q.top = top
   // Vertices alone, to cut the model's outline out of whatever stands behind it.
   q.mesh = new Float32Array((out.length - before) / 10 * 3)
   for (let i = before, j = 0; i < out.length; i += 10) { q.mesh[j++] = out[i]; q.mesh[j++] = out[i + 1]; q.mesh[j++] = Math.max(G - 3, out[i + 2]) }
  }
  return new Float32Array(out)
 }
})()
