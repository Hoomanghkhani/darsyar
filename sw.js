/* Darsyar PWA Service Worker — Instant load + Metro offline support */
const CACHE = 'darsyar-pwa-v1'
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'style.css',
  'product.css',
  'reader.css',
  'exam.css',
  'flashcards.css',
  'planner.css',
  'app.js',
  'data.js',
  'sync.js',
  'merge.js',
  'ui.js',
  'config.js',
  'scoring.js',
  'exam.js',
  'flashcards.js',
  'planner.js',
  'planner-data.js',
  'reader.js',
  'flashcards.json',
  'logo.svg',
  'lesson.svg',
  'mock.svg',
  'study.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'vendor/vazirmatn.ttf',
  'vendor/icons.js',
  'vendor/pdf.mjs',
  'vendor/pdf.worker.mjs'
]

const IMMUTABLE_RE = /\/vendor\/|\.(?:ttf|woff2|svg|png|wasm|bcmap|pfb)$/i

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.allSettled(PRECACHE.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('darsyar-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // Never intercept cross-origin API requests (sync/auth/docs) or private local docs
  if (url.origin !== self.location.origin) return
  if (url.pathname.includes('/v1/') || url.pathname.includes('/docs/')) return

  if (IMMUTABLE_RE.test(url.pathname)) {
    // Cache-First for fonts, PDF.js engine, icons, and SVGs
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})
        }
        return res
      }))
    )
    return
  }

  // Network-First with Cache Fallback for HTML, JS, CSS, JSON, and public exams
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})
        }
        return res
      })
      .catch(async () => {
        const cached = await caches.match(req)
        if (cached) return cached
        if (req.mode === 'navigate') return caches.match('index.html')
        throw new Error('offline')
      })
  )
})
