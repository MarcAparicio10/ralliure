// Rendiment: freqüència de la pantalla (60/90/120 Hz), resolució adaptativa
// i mode bateria baixa. El motor 3D li demana quan dibuixar i amb quina qualitat.
const perf = (() => {
 let hz = 60, measured = false
 let saver = false, saverWhy = ''        // mode bateria baixa actiu i per què ('manual', 'auto')
 let scale = 1, slow = 0                 // 0.78 … 1: multiplica la resolució de render
 let target = 0                          // fps objectiu; 0 = la pantalla
 let lastDraw = 0, costs = [], gaps = [], lastTs = 0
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
   emit()
  }
  requestAnimationFrame(tick)
 }

 const stored = () => { try { return sessionStorage.getItem('ralliure-saver') } catch { return null } }
 function setSaver(on, why = 'manual') {
  saver = !!on; saverWhy = on ? why : ''
  if (why === 'manual') try { sessionStorage.setItem('ralliure-saver', on ? 'on' : 'off') } catch {}
  if (on) scale = Math.min(scale, .7)
  costs = []; gaps = []
  emit()
 }
 // Gràfics màxims en obrir l'app; el mode bateria només si l'usuari el tria (dura la sessió).
 if (stored() === 'on') setSaver(true, 'manual')
 const fps = () => saver ? 30 : target || Math.min(hz, 120)

 return {
  get hz() { return hz },
  get saver() { return saver },
  get saverWhy() { return saverWhy },
  get fps() { return fps() },
  get scale() { return saver ? Math.min(scale, .7) : scale },
  // Arbres, cases, textures de la calçada i ombres de fulles.
  get trees() { return saver ? 260 : 1580 },
  get lite() { return saver },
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
    // Qualitat estable: només baixa, poc i si el mòbil va lent de debò (tres finestres
    // seguides); no torna a pujar fins al tram següent. Els detalls no canvien mai.
    if (++slow < 3) return
    slow = 0
    if (scale > .79) scale = Math.max(.78, scale * .89)
    else if (!target && hz > 60) target = 60
   } else slow = 0
  },
  // Quan el moviment s'atura (pausa, final), reinicia el comptador de temps.
  rest() { lastTs = 0; gaps = [] },
  // Cada tram comença amb la resolució màxima.
  fresh() { scale = 1; target = 0; slow = 0; costs = []; gaps = []; lastTs = 0 }
 }
})()
addEventListener('load', () => setTimeout(perf.measure, 600))
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(perf.measure, 400) })
