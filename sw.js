// RAL·LIURE service worker: the app works without coverage once it has been opened.
// Core files are cached on install. Map tiles, relief and voices are cached as they
// are used, or all at once with "Desa per anar sense cobertura" (files.json).
const VERSION = 'ralliure-v90'
const CORE = [
 './', 'index.html', 'manifest.webmanifest', 'favicon.png', 'icona-180.png', 'icona-192.png',
 'leaflet.css', 'cockpit.css', 'stage.css', 'garage.css', 'ralliure.css', 'drive.css', 'guidance.css', 'sport.css', 'extras.css',
 'leaflet.js', 'routes.js', 'catalog.js', 'catalog2.js', 'views.js', 'previews2.js', 'landmarks.js', 'ravines.js', 'analysis.js', 'clips.js', 'castella.js', 'consells.js', 'cartography.js',
 'vista.js', 'raster.js', 'gr.js', 'car.js', 'studio.js', 'models.js', 'motos.js', 'terrain.js', 'routes-ui.js', 'chrono.js', 'safety.js',
 'positioning.js', 'tracking.js', 'garage.js', 'coach.js', 'limits.js', 'guidance.js', 'metres.js', 'notes.js', 'app.js', 'extras.js', 'perf.js',
 'ralliure.webp', 'vehicles.webp', 'Inter_400Regular.ttf', 'Inter_700Bold.ttf', 'BarlowCondensed_700Bold.ttf', 'BarlowCondensed_700Bold_Italic.ttf',
 'test.mp3'
]

self.addEventListener('install', event => {
 event.waitUntil(caches.open(VERSION).then(cache =>
  Promise.all(CORE.map(file => cache.add(new Request(file, {cache: 'reload'})).catch(() => null)))
 ).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
 event.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith('ralliure-') && k !== VERSION).map(k => caches.delete(k)))
 ).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
 const request = event.request
 if (request.method !== 'GET') return
 const url = new URL(request.url)
 // Fine elevation tiles (AWS Terrain, zoom 13): kept for use without coverage.
 if (url.hostname === 's3.amazonaws.com' && url.pathname.startsWith('/elevation-tiles-prod/')) {
  event.respondWith(caches.open('dem-terrarium').then(cache => cache.match(request).then(hit => hit || fetch(request).then(response => {
   if (response.ok) cache.put(request, response.clone())
   return response
  }))))
  return
 }
 if (url.origin !== location.origin) return
 // Media elements ask for byte ranges; iOS needs real 206 answers, so leave them to the network.
 if (request.headers.has('range')) return
 if (request.mode === 'navigate') {
  event.respondWith(fetch(request.url, {cache: 'no-cache'}).then(response => {
   const copy = response.clone()
   caches.open(VERSION).then(cache => cache.put('index.html', copy))
   return response
  }).catch(() => caches.match('index.html')))
  return
 }
 // Code and page data: the network first, so updates arrive at once; the saved copy without coverage.
 // Pictures, fonts, voices and map tiles do not change: the saved copy first.
 const heavy = /\.(png|webp|jpg|ttf|mp3)$/.test(url.pathname) || url.pathname.includes('/carto/')
 const save = response => {
  if (response.ok && response.status === 200) {
   const copy = response.clone()
   caches.open(VERSION).then(cache => cache.put(url.origin + url.pathname, copy))
  }
  return response
 }
 if (heavy) event.respondWith(caches.match(request, {ignoreSearch: true}).then(hit => hit || fetch(request).then(save)))
 else event.respondWith(fetch(request, {cache: 'no-cache'}).then(save).catch(() => caches.match(request, {ignoreSearch: true})))
})

// Precache every file of the app on request, reporting progress to the page.
self.addEventListener('message', event => {
 if (event.data?.type !== 'precache-all') return
 const port = event.ports[0]
 event.waitUntil((async () => {
  try {
   const list = await fetch('files.json', {cache: 'no-store'}).then(r => r.json())
   const cache = await caches.open(VERSION)
   let done = 0, failed = 0, bytes = 0
   const queue = list.slice()
   async function worker() {
    while (queue.length) {
     const [file, size] = queue.shift()
     try {
      if (!(await cache.match(file))) {
       const response = await fetch(file)
       if (!response.ok) throw Error()
       await cache.put(file, response)
      }
      bytes += size
     } catch { failed++ }
     done++
     if (done % 8 === 0 || done === list.length) port?.postMessage({done, total: list.length, bytes, failed})
    }
   }
   await Promise.all([worker(), worker(), worker(), worker()])
   port?.postMessage({done, total: list.length, bytes, failed, finished: true})
  } catch {
   port?.postMessage({error: true})
  }
 })())
})
