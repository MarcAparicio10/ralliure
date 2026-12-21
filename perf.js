// Rendiment: freqüència de la pantalla (60/90/120 Hz), resolució adaptativa
// i mode bateria baixa. El motor 3D li demana quan dibuixar i amb quina qualitat.
const perf = (() => {
 let hz = 60, measured = false
 let saver = false, saverWhy = ''        // mode bateria baixa actiu i per què ('manual', 'auto')
 let scale = 1                           // 0.55 … 1: multiplica la resolució de render
 let target = 0                          // fps objectiu; 0 = la pantalla
 let lastDraw = 0, costs = [], gaps = [], lastTs = 0, slowSince = 0, retryAt = 0
 const listeners = new Set()
 const emit = () => listeners.forEach(f => { try { f() } catch {} })

 // Mesura la freqüència real de la pantalla amb uns quants fotogrames en repòs.
 function measure() {
  if (document.hidden) return
  const t = []
  const tick = ts => {
   t.push(ts)
   if (t.length < 40) return requestAnimationFrame(tick)
   const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b)
   const median = d[d.length >> 1]
   if (!(median > 0)) return
   const raw = 1000 / median
   hz = raw > 105 ? 120 : raw > 80 ? 90 : raw > 50 ? 60 : raw > 40 ? 45 : 30
   measured = true
   // iPhone en mode d'energia baixa limita la pantalla a 30 Hz: activem també el nostre.
   if (hz <= 30 && stored() === null && !saver) setSaver(true, 'auto')
   emit()
  }
  requestAnimationFrame(tick)
 }

 const stored = () => { try { return localStorage.getItem('ralliure-saver') } catch { return null } }
 function setSaver(on, why = 'manual') {
  saver = !!on; saverWhy = on ? why : ''
  if (why === 'manual') try { localStorage.setItem('ralliure-saver', on ? 'on' : 'off') } catch {}
  if (on) scale = Math.min(scale, .7)
  costs = []; gaps = []
  emit()
 }
 // Preferència desada; si no n'hi ha, automàtic segons la bateria (Android/Chrome).
 const pref = stored()
 if (pref === 'on') setSaver(true, 'manual')
 if (pref === null && navigator.getBattery) {
  navigator.getBattery().then(b => {
   const check = () => {
    if (stored() !== null) return
    const low = !b.charging && b.level <= .2
    if (low && !saver) setSaver(true, 'auto')
    else if (!low && saver && saverWhy === 'auto') setSaver(false, 'auto')
   }
   check()
   b.addEventListener('levelchange', check); b.addEventListener('chargingchange', check)
  }).catch(() => {})
 }

 const fps = () => saver ? 30 : target || Math.min(hz, 120)

 return {
  get hz() { return hz },
  get saver() { return saver },
  get saverWhy() { return saverWhy },
  get fps() { return fps() },
  get scale() { return saver ? Math.min(scale, .7) : scale },
  // Arbres, cases, textures de la calçada i ombres de fulles.
  get trees() { return saver ? 260 : Math.round(1580 * (.45 + .55 * (scale - .55) / .45)) },
  get lite() { return saver || scale < .62 },
  setSaver,
  onChange(f) { listeners.add(f) },
  measure,
  // Limitador: dibuixa només quan toca segons els fps objectiu.
  due(now) {
   const interval = 1000 / fps()
   return now - lastDraw >= interval - 1.5
  },
  // Registra el cost d'un fotograma dibuixat i ajusta la qualitat.
  frame(now, cost, ts) {
   if (lastTs && ts && ts - lastTs < 4000 / fps()) gaps.push(ts - lastTs)
   lastTs = ts || now
   lastDraw = now
   costs.push(cost)
   if (costs.length < 24) return
   const avg = costs.reduce((a, b) => a + b, 0) / costs.length
   const interval = 1000 / fps(), budget = interval * .7
   const missed = gaps.filter(g => g > interval * 1.6).length / Math.max(1, gaps.length)
   costs = []; gaps = []
   if (avg > budget || missed > .25) {
    if (scale > .56) scale = Math.max(.55, scale * .88)
    else if (!saver && fps() > 60) { target = 60; retryAt = now + 20000 }
    slowSince = now
   } else if (avg < budget * .45 && missed < .06) {
    if (scale < 1) scale = Math.min(1, scale * 1.06)
    else if (target && now > retryAt) target = 0
   }
  },
  // Quan el moviment s'atura (pausa, final), reinicia el comptador de temps.
  rest() { lastTs = 0; gaps = [] }
 }
})()
addEventListener('load', () => setTimeout(perf.measure, 600))
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(perf.measure, 400) })
