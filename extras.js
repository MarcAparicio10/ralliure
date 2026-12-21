const APP_VERSION = 'v0.9.1'
// V28 · Enllaços directes a cada tram, comparteix, GPX desats i exportables,
// app instal·lable i mode sense cobertura. Va després d'app.js i embolcalla
// select, enterRoute i routeCard sense canviar-ne el comportament.

// Adreça pública de la versió amb GPS (GitHub Pages, Netlify...). Si està buida,
// la vista incrustada només explica com obrir-la.
const LIVE_URL = 'https://marcaparicio10.github.io/ralliure/'

const embedded = (() => { try { return window.top !== window } catch { return true } })()
const slugify = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
 .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const modeKeys = {car: 'cotxe', moto: 'moto', rally: 'ralli', enduro: 'enduro', four: '4x4'}
const escapeXML = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'})[c])

// ---------- Enllaç directe a cada tram (#cotxe-collsacreu, #moto-...-invers) ----------
function routeSlug(route = r, ride = rideMode, reverse = rev) {
 if (!route || route.ref === 'GPX' || !modeKeys[ride]) return ''
 return modeKeys[ride] + '-' + slugify(route.name) + (reverse ? '-invers' : '')
}
function findSlug(hash) {
 const m = hash.match(/^([a-z0-9]+)-(.+?)(-invers)?$/)
 if (!m) return null
 const ride = Object.keys(modeKeys).find(k => modeKeys[k] === m[1])
 if (!ride) return null
 const pool = routes.filter(v => v.ref !== 'GPX' && (v.genre === ride || ride === 'moto' && v.genre === 'car'))
 const route = pool.find(v => slugify(v.name) === m[2])
 return route ? {route, ride, reverse: !!m[3]} : null
}
function syncHash() {
 const slug = routeSlug()
 const now = location.hash.slice(1)
 try {
  if (slug && now !== slug) location.replace('#' + slug)
  else if (!slug && now) history.replaceState(null, '', location.pathname + location.search)
 } catch {}
}
function applyHash() {
 const hash = decodeURIComponent(location.hash.slice(1))
 if (!hash || hash === routeSlug() || mode === 'gps') return
 const hit = findSlug(hash)
 if (!hit) return
 if (mode === 'play') pause()
 if (!$('garage').hidden) closeGarage()
 rideMode = hit.ride
 try { localStorage.setItem('revolt-catalog', hit.ride) } catch {}
 select(hit.route, hit.reverse)
}
const baseSelect = select
select = function (route, reverse = false) {
 perf.fresh()
 const hz = $('hazard'); if (hz) hz.hidden = true
 baseSelect(route, reverse)
 syncHash()
}

// ---------- GPX importats: es conserven en aquest navegador ----------
const GPX_KEY = 'ralliure-gpx'
function saveGPX() {
 const list = routes.filter(v => v.ref === 'GPX' && labels[v.genre])
  .map(v => ({name: v.name, genre: v.genre, p: v.p.map(([la, lo]) => [+la.toFixed(6), +lo.toFixed(6)])}))
 let dropped = 0
 for (;;) {
  try {
   if (list.length) localStorage.setItem(GPX_KEY, JSON.stringify(list))
   else localStorage.removeItem(GPX_KEY)
   break
  } catch {
   if (!list.length) break
   list.shift(); dropped++
  }
 }
 if (dropped) status('Memòria plena: s’han oblidat ' + dropped + ' GPX antics')
}
function restoreGPX() {
 let list = []
 try { list = JSON.parse(localStorage.getItem(GPX_KEY)) || [] } catch {}
 if (!Array.isArray(list)) return
 for (const item of list) {
  if (!item || !labels[item.genre] || !Array.isArray(item.p) || item.p.length < 3) continue
  const p = item.p.filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]) && Math.abs(q[0]) < 85 && Math.abs(q[1]) <= 180)
  if (p.length < 3) continue
  routes.push({name: String(item.name || 'Ruta GPX').slice(0, 40), genre: item.genre, p, start: 'Inici', end: 'Final', ref: 'GPX'})
 }
}
function forgetGPX(v) {
 const i = routes.indexOf(v)
 if (i < 0 || v.ref !== 'GPX') return
 routes.splice(i, 1)
 saveGPX()
 showCategory(browseMode)
}
const baseEnter = enterRoute
enterRoute = function (v, key) {
 baseEnter(v, key)
 if (v.ref === 'GPX') saveGPX()
}
const baseCard = routeCard
routeCard = function (v) {
 const card = baseCard(v)
 if (v.ref === 'GPX') {
  const x = document.createElement('span')
  x.className = 'forget'; x.setAttribute('role', 'button'); x.tabIndex = 0
  x.textContent = '✕'; x.title = 'Oblida aquest GPX'; x.setAttribute('aria-label', 'Oblida ' + v.name)
  const go = e => { e.preventDefault(); e.stopPropagation(); forgetGPX(v) }
  x.onclick = go
  x.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') go(e) }
  card.append(x)
 }
 return card
}

// ---------- Exporta el traçat en GPX (Garmin, OsmAnd, Wikiloc, amics...) ----------
let downloadsApi = null
if (embedded && window.claude?.use) window.claude.use('downloads').then(d => { downloadsApi = d }).catch(() => {})
function routeGPX() {
 const name = r.name + (rev ? ' (sentit invers)' : '')
 // Fill long straights so other apps, and RAL·LIURE's own importer, accept the track.
 const dense = []
 a.p.forEach((q, i) => {
  const prev = a.p[i - 1]
  if (prev) {
   const parts = Math.ceil(dist(prev, q) / 80)
   for (let k = 1; k < parts; k++) dense.push([prev[0] + (q[0] - prev[0]) * k / parts, prev[1] + (q[1] - prev[1]) * k / parts])
  }
  dense.push(q)
 })
 const points = dense.map(([la, lo]) => '   <trkpt lat="' + la.toFixed(6) + '" lon="' + lo.toFixed(6) + '"/>').join('\n')
 return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="RAL·LIURE" xmlns="http://www.topografix.com/GPX/1/1">\n <metadata><name>' +
  escapeXML(name) + '</name></metadata>\n <trk><name>' + escapeXML(name) + '</name><type>' + escapeXML(labels[rideMode] || '') +
  '</type><trkseg>\n' + points + '\n </trkseg></trk>\n</gpx>\n'
}
async function downloadGPX(note) {
 const xml = routeGPX(), filename = (slugify(r.name) || 'ruta') + (rev ? '-invers' : '') + '.gpx'
 if (embedded) {
  if (!downloadsApi) return note('La descàrrega no està disponible en aquesta vista. Obre l’app a la seva adreça pròpia.')
  try { await downloadsApi.save({filename, data: xml}); note('GPX preparat: ' + filename) }
  catch { note('No s’ha desat el GPX.') }
  return
 }
 const url = URL.createObjectURL(new Blob([xml], {type: 'application/gpx+xml'}))
 const link = document.createElement('a')
 link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove()
 setTimeout(() => URL.revokeObjectURL(url), 5000)
 note('GPX descarregat: ' + filename)
}

// ---------- App instal·lable i sense cobertura ----------
let installEvent = null
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })
const canWorkOffline = !embedded && 'serviceWorker' in navigator && location.protocol !== 'file:'
if (canWorkOffline) {
 addEventListener('load', () => { navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(() => {}) })
}
function saveOffline(button, note) {
 const bar = $('offlineBar')
 button.disabled = true
 navigator.serviceWorker.ready.then(reg => {
  const channel = new MessageChannel()
  channel.port1.onmessage = ({data}) => {
   if (data.error) { button.disabled = false; return note('No s’ha pogut desar. Torna-ho a provar amb connexió.') }
   bar.hidden = false; bar.firstElementChild.style.width = (100 * data.done / data.total) + '%'
   note('Desant… ' + Math.round(data.bytes / 1048576) + ' MB')
   if (data.finished) {
    const pending = data.failed
    // Then the fine relief (14 m) of every tramo of the catalogue.
    const tiles = demTiles()
    let n = 0, bad = 0
    const queue = tiles.slice()
    const worker = async () => {
     while (queue.length) {
      const t = queue.shift()
      try { const r = await fetch(FINE_DEM + '13/' + t + '.png', {mode: 'cors'}); if (!r.ok) bad++ } catch { bad++ }
      n++
      bar.firstElementChild.style.width = (100 * n / tiles.length) + '%'
      note('Relleu detallat… ' + n + ' / ' + tiles.length)
     }
    }
    Promise.all([worker(), worker(), worker(), worker()]).then(() => {
     button.disabled = false
     const missing = pending + bad
     note(missing ? 'Desat amb ' + missing + ' fitxers pendents. Torna-ho a provar amb connexió.' : 'Llest: mapes, relleu detallat i veus disponibles sense cobertura.')
     try { localStorage.setItem('ralliure-offline', String(Date.now())) } catch {}
    })
   }
  }
  reg.active.postMessage({type: 'precache-all'}, [channel.port2])
 }).catch(() => { button.disabled = false; note('El mode sense cobertura no està disponible en aquest navegador.') })
}

// ---------- Botó i finestra «Comparteix» ----------
const shareIcon = 'M18 8.5a3 3 0 1 0-3-3 3 3 0 0 0 3 3zM6 15a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm12 6.5a3 3 0 1 0-3-3 3 3 0 0 0 3 3zM8.6 13.5l6.8 3.8M15.4 6.7l-6.8 3.8'
btn('share', shareIcon)
$('share').title = 'Comparteix el tram'
$('share').setAttribute('aria-label', 'Comparteix el tram')
const option = (id, path, title, sub) => '<button id="' + id + '">' + icon(path) + '<span><b>' + title + '</b><small>' + sub + '</small></span></button>'
function openShare(appOnly = false) {
 if (mode === 'gps') return
 if (!r) appOnly = true
 if (mode === 'play') pause()
 const slug = appOnly ? '' : routeSlug(), base = LIVE_URL && embedded ? LIVE_URL : (location.origin + location.pathname).replace(/index\.html$/, '')
 const link = appOnly ? base : slug ? base + '#' + slug : ''
 let html = ''
 if (appOnly) html += embedded && !LIVE_URL ? '' : '<p class="sub">Envia aquest enllaç perquè altres persones instal·lin RAL·LIURE al mòbil.</p><span class="shareLink" id="shareLink"></span>'
 else if (!slug) html += '<p class="sub">Les rutes GPX no tenen enllaç propi. Descarrega el GPX i envia’l: l’altra persona el pot importar a RAL·LIURE.</p>'
 else if (embedded) html += '<p class="sub">L’adreça d’aquesta pàgina ja obre directament <b>' + escapeXML(r.name) + '</b> en aquest sentit i modalitat. Copia-la amb el botó de compartir de la pàgina.</p>'
 else html += '<p class="sub">Aquest enllaç obre <b>' + escapeXML(r.name) + '</b> en aquest sentit i modalitat.</p><span class="shareLink" id="shareLink"></span>'
 html += '<div class="shareBox">'
 if (link && (!embedded || appOnly)) html += option('sendLink', 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v12m-4-8 4-4 4 4', navigator.share ? 'Envia l’enllaç' : 'Copia l’enllaç', 'WhatsApp, Telegram, correu…')
 if (!appOnly) html += option('getGPX', 'M4 15v5h16v-5M12 4v11m-5-5 5 5 5-5', 'Descarrega el GPX', 'Per a Garmin, OsmAnd, Wikiloc o per passar-lo a un amic')
 if (canWorkOffline) html += option('saveOffline', 'M5 12a7 7 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01M3 3l18 18', 'Desa per anar sense cobertura', 'Mapes locals, relleu detallat i veus (uns 40 MB). Ideal per a pistes i enduro')
 if (!installed()) html += option('installGuide', 'M12 3v12m-5-5 5 5 5-5M5 21h14', 'Instal·la l’app', 'Icona a la pantalla d’inici i pantalla completa')
 if (false) html += option('installApp', 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01', 'Instal·la l’app', 'Icona a la pantalla d’inici i pantalla completa')
 html += '<div class="offlineBar" id="offlineBar" hidden><i></i></div><small id="shareNote" role="status"></small></div>'
 modal(appOnly ? 'Comparteix i instal·la' : 'Comparteix el tram', html)
 const note = t => { if ($('shareNote')) $('shareNote').textContent = t }
 if ($('shareLink')) $('shareLink').textContent = link
 if ($('sendLink')) $('sendLink').onclick = async () => {
  if (navigator.share) {
   try { await navigator.share(appOnly ? {title: 'RAL·LIURE', text: 'Copilot de revolts amb veu', url: link} : {title: 'RAL·LIURE · ' + r.name, text: r.name + ' · ' + labels[rideMode], url: link}); return } catch (e) { if (e?.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(link); note('Enllaç copiat') } catch { note('Selecciona l’enllaç i copia’l') }
 }
 if ($('getGPX')) $('getGPX').onclick = () => downloadGPX(note)
 if ($('saveOffline')) $('saveOffline').onclick = () => saveOffline($('saveOffline'), note)
 if ($('installGuide')) $('installGuide').onclick = () => openInstall()
 if ($('installApp')) $('installApp').onclick = async () => {
  try { installEvent.prompt(); await installEvent.userChoice } catch {}
  installEvent = null; $('installApp').remove()
 }
}
$('share').onclick = () => openShare()
// Also on the start screen, where the header is covered.
const shareApp = document.createElement('button')
shareApp.id = 'shareApp'; shareApp.type = 'button'
shareApp.innerHTML = icon(shareIcon) + '<span>Comparteix</span>'
shareApp.setAttribute('aria-label', 'Comparteix i instal·la l’app')
shareApp.onclick = () => openShare(true)
$('import').before(shareApp)

// ---------- GPS dins d'una vista incrustada ----------
// Moltes vistes incrustades (com l'artifact de Claude) bloquegen la ubicació.
function gpsHelp(blocked) {
 const open = LIVE_URL ? '<p><a href="' + LIVE_URL + (routeSlug() ? '#' + routeSlug() : '') + '" target="_blank" rel="noopener">Obre RAL·LIURE amb GPS ↗</a></p>' : ''
 modal(blocked ? 'El GPS està bloquejat aquí' : 'GPS en una vista incrustada',
  '<p class="sub">Aquesta pàgina s’està mostrant dins d’una altra web, i el navegador ' + (blocked ? 'no li deixa' : 'pot no deixar-li') + ' fer servir la ubicació.</p>' +
  '<p>Aquí pots explorar els trams, el relleu 3D, el temps i la simulació amb la veu del copilot. Per conduir amb el GPS, obre RAL·LIURE a la seva adreça pròpia i afegeix-la a la pantalla d’inici.</p>' + open +
  (blocked ? '' : '<button id="tryGps">Prova el GPS igualment</button>') + '<button class="primary" id="simInstead">Simula el tram</button>')
 if ($('tryGps')) $('tryGps').onclick = () => { $('modal').close(); embeddedChecked = true; $('gps').click() }
 $('simInstead').onclick = () => { $('modal').close(); if (mode !== 'play') $('demo').click() }
}
window.gpsBlocked = () => { if (embedded) setTimeout(() => gpsHelp(true), 50) }
let embeddedChecked = false
if (embedded) {
 const startGps = $('gps').onclick
 $('gps').onclick = e => {
  if (mode === 'gps' || embeddedChecked) return startGps(e)
  gpsHelp(false)
 }
}

// ---------- Inici ----------
restoreGPX()
if (!$('garage').hidden) showCategory(browseMode)
applyHash()
addEventListener('hashchange', applyHash)

// ---------- Instal·lació guiada (V30) ----------
// Android/Chrome: instal·lació d'un toc. iPhone: guia segons el navegador.
const ua = navigator.userAgent
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
const isAndroid = /Android/.test(ua)
const otherIOSBrowser = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat/.test(ua)
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const appLink = () => embedded && LIVE_URL ? LIVE_URL : (location.origin + location.pathname).replace(/index\.html$/, '')
const step = (n, html) => '<li><b>' + n + '</b><span>' + html + '</span></li>'
const shareGlyph = '<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-8 4-4 4 4M6 11H5v9h14v-9h-1"/></svg>'
async function openInstall() {
 if (mode === 'play') pause()
 // Android/Samsung: the system install dialog, straight away.
 if (!embedded && !installed() && !installEvent && isAndroid) {
  // Chrome can take a few seconds to offer installation on the first visit.
  status('Preparant la instal·lació…')
  for (let i = 0; i < 30 && !installEvent; i++) await new Promise(r => setTimeout(r, 100))
 }
 if (!embedded && !installed() && installEvent) {
  try {
   installEvent.prompt()
   installEvent.userChoice.then(c => { if (c?.outcome === 'accepted') status('Instal·lant RAL·LIURE…') }).catch(() => {})
  } catch {}
  installEvent = null; refreshInstall(); return
 }
 let html = ''
 if (embedded) {
  html = '<p class="sub">Aquí dins de Claude no es pot instal·lar. Obre l’adreça de l’app al navegador del mòbil:</p><span class="shareLink" id="installLink"></span><div class="shareBox"><button id="copyInstall" class="primary">Copia l’enllaç</button></div>' + (LIVE_URL ? '<p><a href="' + LIVE_URL + '" target="_blank" rel="noopener">Obre RAL·LIURE ↗</a></p>' : '')
 } else if (installed()) {
  html = '<p class="sub">RAL·LIURE ja està instal·lada en aquest mòbil. 👍</p>'
 } else if (installEvent) {
  html = '<p class="sub">Un toc i tindràs RAL·LIURE a la pantalla d’inici, amb pantalla completa i sense barra del navegador.</p><div class="shareBox"><button id="installNow" class="primary">Instal·la RAL·LIURE</button></div>'
 } else if (otherIOSBrowser) {
  html = '<p class="sub">Al iPhone només Safari instal·la apps web de manera fiable. Obre aquest enllaç a <b>Safari</b>:</p><span class="shareLink" id="installLink"></span><div class="shareBox"><button id="copyInstall" class="primary">Copia l’enllaç</button></div><ol class="steps">' +
   step(1, 'Obre <b>Safari</b> i enganxa l’enllaç a la barra d’adreces.') + step(2, 'Segueix els passos que et sortiran allà.') + '</ol>'
 } else if (isIOS && !otherIOSBrowser) {
  return iosPointer()
 } else if (isIOS) {
  html = '<p class="sub">Al iPhone s’instal·la des del menú de Safari:</p><ol class="steps">' +
   step(1, 'Toca el botó ' + shareGlyph + ' <b>Compartir</b> de la barra de Safari (a baix). Si no el veus, toca <b>···</b> a baix a la dreta i després <b>Compartir</b>.') +
   step(2, 'Llisca cap avall a la llista i toca <b>Afegeix a la pantalla d’inici</b> (o <b>Añadir a pantalla de inicio</b>).') +
   step(3, 'Toca <b>Afegeix</b>. Ja tindràs la icona de RAL·LIURE.') +
   '</ol><p class="note">Si l’has obert des de WhatsApp, Instagram o una altra app, primer toca la icona de Safari o «Obre a Safari».</p>'
 } else if (isAndroid) {
  html = '<p class="sub">A Android s’instal·la des del menú del navegador:</p><ol class="steps">' +
   step(1, 'Obre l’app a <b>Chrome</b> (si ets dins de WhatsApp, toca ⋮ → «Obre a Chrome»).') +
   step(2, 'Toca <b>⋮</b> a dalt a la dreta.') +
   step(3, 'Toca <b>Instal·la l’aplicació</b> o <b>Afegeix a la pantalla d’inici</b>.') + '</ol>'
 } else {
  html = '<p class="sub">Obre aquest enllaç al mòbil per instal·lar RAL·LIURE:</p><span class="shareLink" id="installLink"></span><div class="shareBox"><button id="copyInstall" class="primary">Copia l’enllaç</button></div><p class="note">A l’ordinador, Chrome i Edge mostren una icona d’instal·lar a la barra d’adreces.</p>'
 }
 html += '<small id="installNote" role="status"></small>'
 modal('Instal·la l’app', html)
 const note = t => { if ($('installNote')) $('installNote').textContent = t }
 if ($('installLink')) $('installLink').textContent = appLink()
 if ($('copyInstall')) $('copyInstall').onclick = async () => {
  try { await navigator.clipboard.writeText(appLink()); note('Enllaç copiat') } catch { note('Mantén premut l’enllaç per copiar-lo') }
 }
 if ($('installNow')) $('installNow').onclick = async () => {
  try { installEvent.prompt(); const c = await installEvent.userChoice; note(c?.outcome === 'accepted' ? 'Instal·lant…' : 'Instal·lació cancel·lada') } catch {}
  installEvent = null; refreshInstall()
 }
}
// Botó a la pantalla d'inici: «Instal·la» (fins que estigui instal·lada) o la icona de compartir.
const installBtn = document.createElement('button')
installBtn.id = 'installApp2'; installBtn.type = 'button'
installBtn.innerHTML = icon('M12 3v12m-5-5 5 5 5-5M5 21h14') + '<span>Instal·la</span>'
installBtn.onclick = openInstall
shareApp.before(installBtn)
function refreshInstall() {
 const done = installed()
 installBtn.hidden = done
 document.body.classList.toggle('appInstalled', done)
}
refreshInstall()
addEventListener('beforeinstallprompt', () => setTimeout(refreshInstall))
addEventListener('appinstalled', () => { installEvent = null; refreshInstall(); status('RAL·LIURE instal·lada') })
// Avís a baix, el primer cop, només al mòbil i fins que es tanqui.
let bannerOff = false
try { bannerOff = sessionStorage.getItem('ralliure-install-banner') === 'off' } catch {}
if (!installed() && !bannerOff && matchMedia('(pointer: coarse)').matches) {
 const bar = document.createElement('div')
 bar.id = 'installBanner'
 bar.innerHTML = '<img src="icona-192.png" alt="" width="40" height="40"><span><b>Instal·la RAL·LIURE</b><small>A la pantalla d’inici, com una app</small></span><button type="button" id="bannerGo" class="primary">Instal·la</button><button type="button" id="bannerX" aria-label="Tanca">✕</button>'
 $('garage').append(bar)
 const close = () => { bar.remove(); try { sessionStorage.setItem('ralliure-install-banner', 'off') } catch {} }
 $('bannerGo').onclick = () => { bar.remove(); openInstall() }
 $('bannerX').onclick = close
}

// ---------- Mode bateria baixa (V31) ----------
const saverBtn = document.createElement('button')
saverBtn.id = 'saver'; saverBtn.type = 'button'
$('layers').append(saverBtn)
function saverUI() {
 const on = perf.saver
 saverBtn.innerHTML = icon('M3 8h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM21 11v2' + (on ? 'M5 11h3v2H5z' : 'M5 11h9v2H5z'))
 saverBtn.setAttribute('aria-pressed', String(on))
 const label = on ? 'Mode bateria baixa activat' + (perf.saverWhy === 'auto' ? ' (automàtic)' : '') : 'Activa el mode bateria baixa'
 saverBtn.title = label; saverBtn.setAttribute('aria-label', label)
 document.body.classList.toggle('saver', on)
}
let saverTimer
function saverToast(text) {
 let n = document.querySelector('.saverNote')
 if (!n) { n = document.createElement('div'); n.className = 'saverNote'; n.setAttribute('role', 'status'); document.querySelector('main section').append(n) }
 n.textContent = text; n.hidden = false
 clearTimeout(saverTimer); saverTimer = setTimeout(() => { n.hidden = true }, 2600)
}
saverBtn.onclick = () => {
 perf.setSaver(!perf.saver, 'manual')
 saverToast(perf.saver ? 'Bateria baixa: 30 fps i gràfics lleugers' : 'Gràfics complets · ' + perf.hz + ' Hz')
}
let wasSaver = perf.saver
perf.onChange(() => {
 saverUI(); terrain.refine()
 if (perf.saver !== wasSaver && perf.saverWhy === 'auto') saverToast(perf.saver ? 'Bateria baixa: gràfics lleugers activats' : 'Gràfics complets')
 wasSaver = perf.saver
})
saverUI()

// iPhone: Apple no deixa obrir «Afegeix a la pantalla d'inici» des d'una web.
// Assenyalem el botó exacte de Safari amb una fletxa sobre la pantalla.
function iosPointer() {
 document.getElementById('iosPointer')?.remove()
 const v = +(ua.match(/OS (\d+)_/) || [])[1] || 0
 const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
 const modern = v >= 26
 const o = document.createElement('div')
 o.id = 'iosPointer'
 o.className = ipad ? 'top' : modern ? 'right' : 'center'
 o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Com afegir RAL·LIURE a la pantalla d’inici')
 const first = ipad ? 'Toca ' + shareGlyph + ' <b>Compartir</b>, a dalt a la dreta.'
  : modern ? 'Toca <b>···</b> aquí baix i després ' + shareGlyph + ' <b>Compartir</b>.'
  : 'Toca ' + shareGlyph + ' <b>Compartir</b>, aquí baix.'
 o.innerHTML = '<div class="card"><img src="icona-192.png" alt="" width="52" height="52"><ol class="steps">' +
  step(1, first) + step(2, 'Toca <b>Afegeix a la pantalla d’inici</b> (llisca la llista si no el veus).') + step(3, 'Toca <b>Afegeix</b>.') +
  '</ol><button type="button" class="primary" id="pointerOk">D’acord</button><button type="button" id="pointerHelp">No ho trobo</button></div><div class="arrow" aria-hidden="true"><svg viewBox="0 0 40 60"><path d="M20 2v50m-14-14 14 16 14-16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>'
 document.body.append(o)
 const close = () => o.remove()
 $('pointerOk').onclick = close
 o.onclick = e => { if (e.target === o) close() }
 $('pointerHelp').onclick = () => { close(); openInstallHelp() }
}
function openInstallHelp() {
 modal('Instal·la l’app', '<ol class="steps">' +
  step(1, 'Comprova que l’has obert amb <b>Safari</b>. Si ets dins de WhatsApp, Instagram o una altra app, toca «Obre a Safari» o la brúixola.') +
  step(2, 'A Safari, toca ' + shareGlyph + ' <b>Compartir</b>. A l’iOS 26 és dins de <b>···</b>, a baix a la dreta.') +
  step(3, 'Llisca cap avall i toca <b>Afegeix a la pantalla d’inici</b>. Si no hi és, toca <b>Edita les accions</b> al final de la llista i activa-la.') +
  '</ol><p class="note">Adreça: ' + escapeXML(appLink()) + '</p>')
}

// Zoom-13 relief tiles around every tramo of the catalogue (same margin as the 3D view).
function demTiles() {
 const set = new Set()
 for (const r of routes) {
  if (r.ref === 'GPX') continue
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [la, lo] of r.p) {
   const n = 2 ** 13 * 256, X = (lo / 360 + .5) * n, Y = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n
   x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y)
  }
  let pad = 100, nx, ny, tx0, ty0
  for (;;) {
   tx0 = Math.floor((x0 - pad) / 256); ty0 = Math.floor((y0 - pad) / 256)
   nx = Math.floor((x1 + pad) / 256) - tx0 + 1; ny = Math.floor((y1 + pad) / 256) - ty0 + 1
   if (nx * ny <= 40 || pad <= 32) break
   pad -= 24
  }
  if (nx * ny <= 40) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) set.add((tx0 + i) + '/' + (ty0 + j))
 }
 return [...set]
}

// ---------- Estat tècnic al panell ⓘ (V31) ----------
{
 const showInfo = $('info').onclick
 $('info').onclick = e => {
  showInfo(e)
  const p = document.createElement('p'); p.className = 'note'
  const fine = terrain.detail?.()
  p.textContent = 'RAL·LIURE ' + APP_VERSION + ' · Pantalla: ' + perf.hz + ' Hz · dibuix a ' + perf.fps + ' fps · resolució ' + Math.round(perf.scale * 100) + '%' +
   (perf.saver ? ' · mode bateria baixa' : '') + ' · Relleu: ' + fine
  $('content').append(p)
 }
}

// ---------- Interfície neta (V31) ----------
{
 const s = $('status')
 const calm = () => s.classList.toggle('quiet', s.textContent.trim() === 'Vista prèvia')
 new MutationObserver(calm).observe(s, {childList: true, characterData: true, subtree: true})
 calm()
}
