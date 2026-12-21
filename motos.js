// Motos 3D pròpies de RAL·LIURE: una esportiva i una d'enduro, amb pilot. Disseny original,
// sense copiar cap model comercial. Mateix format que car.js: x lateral, y (el morro és
// negatiu), z amunt, en metres; punts, cares amb color i normals.
function motoMesh(id, detail) {
 const enduro = id === 'enduro', points = [], faces = [], normals = []
 const {sin, cos, PI, abs, max, min, sign, hypot} = Math, mix = (a, b, t) => a + (b - a) * t
 const q = detail ? 1 : .55, seg = n => max(5, Math.round(n * q))
 const satin = 0x191d23, matte = 0x151619, gloss = 0x20242b, steel = 0xc0cedb, dark = 0x454954, glass = 0x162637, lamp = 0xebfbff, red = 0xf42631
 const paint = enduro ? 0x12a39b : 0xffbf1f, second = enduro ? 0xf3f5f2 : 0xf3f2ec, suit = enduro ? 0x2a3140 : 0x24272e

 // Parametric surface; coincident vertices (closed rings, poles) share their normal.
 function grid(col, nu, nv, fn) {
  const base = points.length, w = nu + 1, own = new Map(), key = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
   const p = fn(i / nu, j / nv); points.push(p); normals.push([0, 0, 0])
   key.push(p.map(v => Math.round(v * 5e4)).join())
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
   const a = j * w + i, b = a + 1, c = a + w, d = c + 1
   for (const [r, s, t] of [[a, b, d], [a, d, c]]) {
    const A = points[base + r], B = points[base + s], C = points[base + t]
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (hypot(...n) < 1e-10) continue
    faces.push([base + r, base + s, base + t, col])
    for (const k of [r, s, t]) { const o = own.get(key[k]) || [0, 0, 0]; for (let m = 0; m < 3; m++) o[m] += n[m]; own.set(key[k], o) }
   }
  }
  key.forEach((k, i) => { const o = own.get(k); if (o) normals[base + i] = o })
 }
 const spline = (list, t) => {
  const n = list.length - 1, x = min(n - 1e-6, t * n), i = Math.floor(x), f = x - i
  const [a, b, c, d] = [list[max(0, i - 1)], list[i], list[i + 1], list[min(n, i + 2)]]
  return b.map((v, k) => { const m0 = (c[k] - a[k]) / 2, m1 = (d[k] - v) / 2, g = f * f, h = g * f; return (2 * h - 3 * g + 1) * v + (h - 2 * g + f) * m0 + (3 * g - 2 * h) * c[k] + (h - g) * m1 })
 }
 // Body along y: sections [y, z, half width, half height]; e squares the corners off.
 function loft(col, list, e = 2.4, n = 16, ring = 20) {
  const pow = v => sign(v) * abs(v) ** (2 / e)
  grid(col, seg(ring), seg(n), (u, v) => { const [y, z, a, b] = spline(list, v), t = u * PI * 2; return [max(0, a) * pow(cos(t)), y, z + max(0, b) * pow(sin(t))] })
  for (const [y, z, a, b] of [list[0], list.at(-1)]) if (a > .012) grid(col, seg(ring), 1, (u, v) => { const t = u * PI * 2; return [a * v * pow(cos(t)), y, z + b * v * pow(sin(t))] })
 }
 // Round section along a path [x, y, z, radius]; wide stretches it sideways.
 function limb(col, list, n = 8, ring = 10, wide = 1, smooth = true) {
  const at = t => smooth ? spline(list, t) : (() => { const x = min(list.length - 1 - 1e-6, t * (list.length - 1)), i = Math.floor(x); return list[i].map((v, k) => mix(v, list[i + 1][k], x - i)) })()
  grid(col, seg(ring), seg(n), (u, v) => {
   const p = at(v), a = at(max(0, v - .02)), b = at(min(1, v + .02))
   let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = hypot(...d) || 1; d = d.map(k => k / l)
   let s = abs(d[0]) > .9 ? [0, 1, 0] : [1, 0, 0]
   const k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2]; s = s.map((m, i) => m - k * d[i]); const m = hypot(...s); s = s.map(i => i / m)
   const o = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], t = u * PI * 2, r = max(.0005, p[3])
   return [0, 1, 2].map(i => p[i] + r * (cos(t) * s[i] * wide + sin(t) * o[i]))
  })
 }
 const rod = (col, a, b, r, ring = 8) => limb(col, [[...a, r], [...b, r]], 1, ring, 1, false)
 const ball = (col, c, r, t0 = 0, t1 = PI, a0 = 0, a1 = PI * 2) => grid(col, seg(18), seg(12), (u, v) => {
  const t = mix(t0, t1, v), a = mix(a0, a1, u); return [c[0] + r[0] * sin(t) * cos(a), c[1] + r[1] * sin(t) * sin(a), c[2] + r[2] * cos(t)]
 })
 const both = fn => { fn(1); fn(-1) }
 // Thin shaped panel at each side: outline [[y, z], ...] with x from side(y, z).
 function panel(col, outline, side, s) {
  const c = outline.reduce((a, p) => [a[0] + p[0] / outline.length, a[1] + p[1] / outline.length], [0, 0]), n = outline.length
  grid(col, n * 2, 4, (u, v) => {
   const x = u * n, i = Math.floor(x) % n, f = x - Math.floor(x), a = outline[i], b = outline[(i + 1) % n]
   const y = mix(c[0], mix(a[0], b[0], f), v), z = mix(c[1], mix(a[1], b[1], f), v)
   return [s * (side(y, z) + .012 * (1 - v ** 4)), y, z]
  })
 }

 function wheel(y, R, w, rear) {
  const ri = R - (enduro ? .075 : .068), rc = (R + ri) / 2, h = (R - ri) / 2
  const ring = (col, r, x0, a, b, n, m) => grid(col, seg(n), seg(m), (u, v) => { const t = u * PI * 2, k = v * PI * 2, d = r + b * cos(k); return [x0 + a * sin(k), y + d * sin(t), R + d * cos(t)] })
  ring(matte, rc, 0, w / 2, h, 44, 10)
  if (enduro) for (let i = 0, n = detail ? 34 : 20; i < n; i++) for (const x of i % 2 ? [-.6, .6] : [0]) {
   // Knobby tyre: staggered blocks standing proud of the tread.
   const t = i / n * PI * 2, d = R - .006 - abs(x) * .018, k = .017
   grid(matte, 4, 2, (u, v) => { const a = u * PI * 2 + PI / 4, r = d + v * .02, f = t + k * sin(a) / R * 1.4; return [x * w * .5 + k * cos(a), y + r * sin(f), R + r * cos(f)] })
   grid(matte, 4, 1, (u, v) => { const a = u * PI * 2 + PI / 4, r = d + .02, f = t + v * k * sin(a) / R * 1.4; return [x * w * .5 + v * k * cos(a), y + r * sin(f), R + r * cos(f)] })
  }
  ring(enduro ? steel : satin, ri - .004, 0, w * .33, .013, 40, 8)
  rod(dark, [-.075, y, R], [.075, y, R], .034, 14)
  if (enduro) for (let i = 0, n = detail ? 32 : 14; i < n; i++) { const t = i / n * PI * 2, s = i % 2 ? 1 : -1; rod(steel, [s * .045, y + .03 * sin(t + .5 * s), R + .03 * cos(t + .5 * s)], [0, y + ri * sin(t), R + ri * cos(t)], .0025, 4) }
  else for (let i = 0; i < 5; i++) both(s => { const t = i / 5 * PI * 2 + s * .17, a = i / 5 * PI * 2; limb(satin, [[s * .022, y + .03 * sin(a), R + .03 * cos(a), .015], [s * .02, y + ri * .55 * sin(a + s * .08), R + ri * .55 * cos(a + s * .08), .011], [s * .012, y + ri * sin(t), R + ri * cos(t), .010]], 4, 6) })
  // Brake discs
  const disc = (x, r) => grid(steel, seg(32), 1, (u, v) => { const t = u * PI * 2, d = mix(r * .68, r, v); return [x, y + d * sin(t), R + d * cos(t)] })
  if (rear) disc(-.062, .105); else if (enduro) disc(-.06, .13); else both(s => disc(s * .062, .155))
 }
 const fw = enduro ? [-.75, .345] : [-.72, .3], rw = enduro ? [.73, .335] : [.7, .315]
 wheel(...fw, enduro ? .085 : .118); wheel(...rw, enduro ? .115 : .185, true)

 if (!enduro) {
  // ---- Sports bike ----
  both(s => {
   rod(steel, [s * .098, -.72, .3], [s * .098, -.60, .56], .021, 10); rod(0xc79440, [s * .098, -.61, .54], [s * .098, -.455, .9], .026, 10)
   limb(dark, [[s * .085, -.70, .42, .022], [s * .085, -.665, .47, .024], [s * .085, -.64, .43, .018]], 4, 8)
   // Swingarm, footrest, clip-on bar with grip and lever, mirror
   limb(satin, [[s * .10, .16, .43, .034], [s * .125, .42, .40, .032], [s * .118, .70, .315, .026]], 8, 10)
   rod(steel, [s * .14, .30, .42], [s * .235, .30, .42], .011)
   rod(satin, [s * .09, -.46, .925], [s * .23, -.435, .915], .014); rod(matte, [s * .21, -.44, .916], [s * .335, -.40, .905], .018, 10)
   rod(steel, [s * .23, -.475, .905], [s * .345, -.455, .89], .006, 5)
   limb(satin, [[s * .15, -.70, .99, .010], [s * .25, -.70, 1.07, .009], [s * .305, -.67, 1.085, .008]], 4, 6)
   ball(gloss, [s * .335, -.665, 1.085], [.062, .022, .034])
  })
  // Front mudguard over the tyre
  grid(paint, seg(12), seg(18), (u, v) => { const a = mix(-.95, 1.0, v), k = u * 2 - 1, r = .332 - .035 * k * k; return [.075 * k * (1 - .25 * abs(v - .5)), -.72 + r * sin(a), .3 + r * cos(a)] })
  // Engine, radiator and belly pan
  loft(satin, [[-.36, .50, .13, .15], [-.1, .47, .165, .2], [.16, .46, .15, .18], [.28, .47, .1, .13]], 4)
  loft(matte, [[-.50, .55, .15, .12], [-.44, .55, .15, .13]], 6, 2)
  loft(gloss, [[-.50, .30, .055, .035], [-.36, .275, .125, .07], [0, .255, .135, .075], [.3, .27, .10, .055], [.44, .30, .03, .02]], 2.8)
  // Nose with a single round lamp
  loft(paint, [[-.955, .85, .05, .045], [-.93, .855, .115, .085], [-.84, .87, .175, .12], [-.68, .88, .215, .125], [-.5, .87, .225, .12], [-.38, .86, .19, .09]], 2.5, 18, 26)
  ball(matte, [0, -.925, .85], [.074, .045, .064]); ball(lamp, [0, -.95, .85], [.052, .032, .046])
  // Side fairings: main panel, white flash and dark vent
  const flank = (y, z) => .185 + .035 * cos((y + .3) * 2.4) - .11 * max(0, .62 - z) - .02
  both(s => {
   panel(paint, [[-.74, .84], [-.62, .62], [-.46, .38], [-.24, .29], [.10, .30], [.16, .42], [-.02, .60], [-.12, .80], [-.36, .88]], flank, s)
   panel(second, [[-.60, .74], [-.50, .58], [-.10, .47], [.12, .44], [.0, .56], [-.2, .66]], (y, z) => flank(y, z) + .008, s)
   panel(gloss, [[-.40, .50], [-.33, .37], [-.05, .345], [.06, .37], [-.08, .43]], (y, z) => flank(y, z) + .009, s)
  })
  // Windscreen
  grid(glass, seg(14), seg(10), (u, v) => { const k = u * 2 - 1, w = mix(.165, .11, v); return [w * k, -.86 + .42 * v + .10 * k * k * (1 - .3 * v), .955 + .20 * sin(v * 1.25) - .075 * k * k] })
  // Tank, seat, tail and lights
  loft(paint, [[-.44, .90, .06, .04], [-.36, .925, .145, .095], [-.2, .945, .18, .125], [-.02, .925, .165, .11], [.10, .88, .105, .07], [.15, .86, .07, .045]], 2.5, 18, 24)
  loft(gloss, [[-.32, 1.03, .012, .008], [-.24, 1.062, .045, .017], [-.16, 1.068, .045, .017], [-.09, 1.05, .012, .008]], 2)
  loft(matte, [[.08, .845, .08, .04], [.2, .85, .135, .045], [.34, .865, .145, .045], [.46, .90, .11, .04]], 3)
  loft(paint, [[.30, .83, .10, .05], [.46, .885, .13, .065], [.64, .955, .10, .05], [.80, 1.0, .06, .03], [.90, 1.015, .025, .012]], 2.6)
  loft(second, [[.50, .952, .03, .012], [.60, .99, .055, .015], [.72, 1.02, .04, .012]], 2.4)
  loft(red, [[.86, 1.0, .042, .012], [.905, 1.008, .036, .011]], 3, 2)
  limb(satin, [[0, .72, .93, .02], [0, .84, .80, .014], [0, .92, .70, .01]], 5, 6, 2.6)
  // Exhaust on the right-hand side
  limb(dark, [[-.05, -.2, .33, .024], [-.09, .12, .26, .027], [-.15, .36, .31, .03]], 8, 8)
  limb(steel, [[-.155, .32, .30, .036], [-.17, .42, .335, .052], [-.18, .66, .42, .054], [-.18, .72, .44, .044]], 7, 14); rod(matte, [-.18, .715, .438], [-.18, .735, .446], .034, 12)
 } else {
  // ---- Enduro ----
  both(s => {
   rod(steel, [s * .1, -.75, .345], [s * .1, -.615, .72], .022, 10); rod(0xc79440, [s * .1, -.63, .68], [s * .1, -.47, 1.12], .027, 10)
   limb(second, [[s * .118, -.76, .36, .02], [s * .122, -.71, .52, .026], [s * .12, -.655, .66, .02]], 5, 8)
   limb(steel, [[s * .10, .14, .50, .032], [s * .118, .44, .43, .028], [s * .11, .73, .335, .024]], 8, 10)
   rod(steel, [s * .12, .12, .40], [s * .26, .12, .40], .015)
   // Wide bar, grip and hand guard
   limb(dark, [[0, -.46, 1.15, .013], [s * .13, -.45, 1.17, .013], [s * .27, -.40, 1.205, .013], [s * .30, -.385, 1.207, .013]], 6, 8); rod(matte, [s * .28, -.392, 1.206], [s * .41, -.35, 1.2], .019, 10)
   limb(second, [[s * .20, -.50, 1.19, .012], [s * .31, -.52, 1.195, .04], [s * .40, -.475, 1.19, .042], [s * .435, -.38, 1.195, .014]], 8, 8)
   // Radiator shroud with a white flash, side number panel
   const out = (y, z) => .165 + .05 * cos((y + .22) * 3.2) - .12 * max(0, .74 - z)
   panel(paint, [[-.50, .98], [-.46, .74], [-.30, .60], [-.12, .62], [.02, .78], [.14, .93], [-.12, 1.02]], out, s)
   panel(second, [[-.40, .90], [-.35, .76], [-.22, .71], [-.02, .82], [.06, .90], [-.2, .94]], (y, z) => out(y, z) + .008, s)
   panel(second, [[.14, .92], [.17, .72], [.40, .70], [.66, .86], [.60, .94]], () => .125, s)
   panel(paint, [[.30, .90], [.34, .76], [.46, .78], [.60, .87], [.52, .92]], () => .134, s)
  })
  // Frame, engine, skid plate
  loft(satin, [[-.28, .52, .09, .14], [-.1, .50, .13, .19], [.12, .47, .13, .17], [.24, .48, .08, .11]], 4)
  for (let i = 0; i < 5; i++) loft(dark, [[-.20, .60 + i * .035, .10, .008], [.02, .60 + i * .035, .10, .008]], 5, 1)
  loft(dark, [[-.34, .42, .05, .05], [-.2, .30, .10, .03], [.14, .285, .10, .025], [.24, .33, .06, .02]], 3)
  limb(steel, [[0, -.42, .98, .03], [0, -.38, .7, .024], [0, -.3, .42, .02], [0, -.05, .32, .018], [0, .2, .36, .02]], 12, 8)
  rod(red, [0, .28, .52], [0, .16, .82], .032, 10)
  // High mudguards, lamp mask, tank and long seat
  grid(paint, seg(10), seg(16), (u, v) => { const k = u * 2 - 1, w = .035 + .085 * sin(min(1, v * 1.7) * PI / 2) * (1 - .25 * v); return [w * k, -1.10 + .72 * v, .80 + .10 * sin(v * 2.1) - .055 * k * k * (.4 + v)] })
  loft(second, [[-.60, 1.0, .075, .09], [-.575, 1.02, .115, .135], [-.52, 1.04, .10, .11]], 3, 4); ball(lamp, [0, -.60, .975], [.062, .022, .04])
  loft(paint, [[-.40, .98, .06, .05], [-.25, 1.0, .12, .085], [-.05, .985, .12, .07], [.06, .96, .08, .05]], 2.6)
  loft(matte, [[-.30, 1.075, .035, .015], [-.1, 1.05, .085, .035], [.2, 1.0, .115, .05], [.5, 1.0, .11, .045], [.72, 1.03, .07, .025]], 3)
  grid(paint, seg(10), seg(12), (u, v) => { const k = u * 2 - 1, w = mix(.115, .06, v); return [w * k, .52 + .52 * v, .955 + .13 * v - .045 * k * k] })
  loft(red, [[.93, 1.055, .035, .012], [.965, 1.062, .03, .010]], 3, 2)
  limb(dark, [[-.04, -.24, .52, .024], [-.12, -.20, .36, .036], [-.13, .10, .42, .03], [-.13, .32, .62, .028]], 10, 9)
  limb(steel, [[-.135, .30, .60, .03], [-.15, .38, .68, .05], [-.15, .62, .82, .05], [-.15, .68, .855, .032]], 6, 12)
 }

 // ---- Rider ----
 const R = enduro
  ? {hip: [.20, 1.13], waist: [.17, 1.27], chest: [.04, 1.46], neck: [-.04, 1.60], head: [-.09, 1.72], sh: [.19, 0, 1.53], el: [.39, -.13, 1.36], ha: [.345, -.37, 1.21], kn: [.20, -.13, .87], an: [.165, .13, .50], toe: [-.09, .42]}
  : {hip: [.27, .97], waist: [.17, 1.12], chest: [-.05, 1.24], neck: [-.19, 1.30], head: [-.31, 1.375], sh: [.19, -.13, 1.27], el: [.33, -.13, 1.04], ha: [.29, -.41, .925], kn: [.215, -.10, .79], an: [.165, .33, .50], toe: [.15, .42]}
 const jersey = enduro ? 0xe9ece8 : 0xf0b51d
 limb(suit, [[0, R.hip[0] + .05, R.hip[1] - .05, .06], [0, ...R.hip, .118], [0, ...R.waist, .112]], 8, 16, 1.38)
 limb(jersey, [[0, ...R.waist, .114], [0, mix(R.waist[0], R.chest[0], .5), mix(R.waist[1], R.chest[1], .55), .124], [0, ...R.chest, .125], [0, mix(R.chest[0], R.neck[0], .6), mix(R.chest[1], R.neck[1], .6), .10], [0, ...R.neck, .055]], 12, 18, 1.5)
 if (!enduro) limb(suit, [[0, .1, 1.255, .03], [0, 0, 1.345, .055], [0, -.12, 1.385, .045], [0, -.17, 1.385, .015]], 8, 10, 1.3)
 both(s => {
  limb(jersey, [[s * .12, R.sh[1], R.sh[2], .07], [s * R.sh[0], R.sh[1], R.sh[2] - .01, .076], [s * mix(R.sh[0], R.el[0], .55), mix(R.sh[1], R.el[1], .55), mix(R.sh[2], R.el[2], .5), .06], [s * R.el[0], R.el[1], R.el[2], .052]], 9, 11)
  limb(enduro ? paint : suit, [[s * R.el[0], R.el[1], R.el[2], .053], [s * mix(R.el[0], R.ha[0], .5), mix(R.el[1], R.ha[1], .5), mix(R.el[2], R.ha[2], .5), .045], [s * R.ha[0], R.ha[1] + .03, R.ha[2] + .01, .035]], 7, 10)
  ball(matte, [s * R.ha[0], R.ha[1], R.ha[2] + .008], [.048, .045, .036])
  limb(suit, [[s * .085, R.hip[0] + .01, R.hip[1] - .02, .10], [s * .15, mix(R.hip[0], R.kn[0], .5), mix(R.hip[1], R.kn[1], .42), .087], [s * R.kn[0], R.kn[1], R.kn[2], .062]], 9, 12)
  ball(enduro ? second : paint, [s * (R.kn[0] + .012), R.kn[1] - .02, R.kn[2]], [.052, .06, .068])
  limb(suit, [[s * R.kn[0], R.kn[1], R.kn[2], .062], [s * mix(R.kn[0], R.an[0], .45), mix(R.kn[1], R.an[1], .5), mix(R.kn[2], R.an[2], .45), .06], [s * R.an[0], R.an[1], R.an[2], .045]], 8, 11)
  limb(enduro ? second : matte, [[s * mix(R.kn[0], R.an[0], .55), mix(R.kn[1], R.an[1], .6), mix(R.kn[2], R.an[2], .6), .066], [s * R.an[0], R.an[1], R.an[2], .054], [s * R.an[0], mix(R.an[1], R.toe[0], .35), R.toe[1] + .02, .05], [s * (R.an[0] + .012), R.toe[0], R.toe[1] - .005, .032]], 9, 10)
 })
 const [hy, hz] = R.head
 ball(enduro ? second : paint, [0, hy, hz], [.122, .148, .135]); ball(suit, [0, hy + .02, hz - .055], [.118, .138, .085])
 grid(enduro ? paint : second, 4, seg(14), (u, v) => { const t = mix(.25, 2.3, v), x = mix(-.026, .026, u); return [x, hy + .150 * sin(t), hz + .137 * cos(t)] })
 grid(glass, seg(14), seg(6), (u, v) => { const a = mix(-1.05, 1.05, u), t = mix(1.22, 1.72, v); return [.126 * sin(t) * sin(a), hy - .153 * sin(t) * cos(a), hz + .137 * cos(t)] })
 if (enduro) {
  // Chin bar and peak of the off-road helmet
  limb(second, [[.09, hy - .06, hz - .07, .035], [0, hy - .18, hz - .08, .034], [-.09, hy - .06, hz - .07, .035]], 8, 8)
  grid(paint, seg(8), 5, (u, v) => { const k = u * 2 - 1; return [k * (.105 - .02 * v), hy - .085 - .15 * v + .025 * k * k, hz + .10 + .035 * v - .035 * k * k] })
 }
 return {points, faces, normals}
}
const isBike = id => id === 'moto' || id === 'enduro'
