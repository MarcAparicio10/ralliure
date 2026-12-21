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
    button.disabled = false
    note(data.failed ? 'Desat amb ' + data.failed + ' fitxers pendents. Torna-ho a provar amb connexió.' : 'Llest: mapes locals, relleu i veus disponibles sense cobertura.')
    try { localStorage.setItem('ralliure-offline', String(Date.now())) } catch {}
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
 if (canWorkOffline) html += option('saveOffline', 'M5 12a7 7 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01M3 3l18 18', 'Desa per anar sense cobertura', 'Mapes locals, relleu i veus (uns 25 MB). Ideal per a pistes i enduro')
 if (installEvent) html += option('installApp', 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 18h.01', 'Instal·la l’app', 'Icona a la pantalla d’inici i pantalla completa')
 else if (!embedded && !matchMedia('(display-mode: standalone)').matches) html += '<p class="note">Per instal·lar-la al mòbil: a Safari, Comparteix › «Afegeix a la pantalla d’inici»; a Chrome, menú ⋮ › «Instal·la l’aplicació».</p>'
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
