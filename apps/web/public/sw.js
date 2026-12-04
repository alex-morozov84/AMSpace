importScripts('/finance-offline-db.js')

const VERSIONED_CACHE_NAME = /^amcore-v[0-9]+$/u
const CACHE_NAME = 'amcore-v8'
const FINANCE_CACHE_NAME = 'amspace-finance-offline-v3'
const VERSIONED_FINANCE_CACHE_NAME = /^amspace-finance-offline-v[0-9]+$/u

// Assets to cache on install
const STATIC_ASSETS = ['/icons/icon-192x192.png', '/icons/icon-512x512.png']
const OFFLINE_ASSETS = ['/finance-offline-shell.js', '/finance-offline.css']
const FINANCE_PATH = /^(.*)\/apps\/finance\/?$/
const OFFLINE_ACTIONS = new Set([
  'active',
  'trust',
  'switchOwner',
  'list',
  'enqueue',
  'replace',
  'remove',
  'pending',
  'logout',
])

function cacheFinanceShell(cache, shell) {
  return cache.addAll(
    [shell, ...OFFLINE_ASSETS].map((path) => new Request(path, { cache: 'reload' }))
  )
}

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME)
      const shell = await self.financeOfflineDb.shell()
      if (shell) {
        const financeCache = await caches.open(FINANCE_CACHE_NAME)
        await cacheFinanceShell(financeCache, shell)
      }
      await cache.addAll(STATIC_ASSETS)
      await self.skipWaiting()
    })()
  )
})

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys()
      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              (VERSIONED_FINANCE_CACHE_NAME.test(name) && name !== FINANCE_CACHE_NAME) ||
              (VERSIONED_CACHE_NAME.test(name) && name !== CACHE_NAME)
          )
          .map((name) => caches.delete(name))
      )
      await self.clients.claim()
    })()
  )
})

async function warmFinanceShell(client) {
  const match = new URL(client.url).pathname.match(FINANCE_PATH)
  if (!match) throw new Error('not-finance')
  const shell = match[1] + '/finance-offline'
  const cache = await caches.open(FINANCE_CACHE_NAME)
  const cached = await Promise.all([shell, ...OFFLINE_ASSETS].map((path) => cache.match(path)))
  if (!cached.every(Boolean)) await cacheFinanceShell(cache, shell)
  return shell
}

self.addEventListener('message', (event) => {
  const { scope, command, args } = event.data ?? {}
  const port = event.ports[0]
  if (
    scope !== 'finance-offline' ||
    !port ||
    !event.source ||
    new URL(event.source.url).origin !== self.location.origin
  )
    return
  event.waitUntil(
    (async () => {
      try {
        if (!OFFLINE_ACTIONS.has(command)) throw new Error('unknown-command')
        const parameters =
          command === 'trust'
            ? { ...args, shell: await warmFinanceShell(event.source) }
            : (args ?? {})
        const value = await self.financeOfflineDb[command](parameters)
        port.postMessage({ ok: true, value })
        if (command === 'switchOwner' || (command === 'logout' && value === true)) {
          const tabs = await self.clients.matchAll({ type: 'window' })
          for (const tab of tabs) tab.postMessage({ scope: 'finance-offline-owner-changed' })
        }
      } catch (error) {
        port.postMessage({
          ok: false,
          code: error.message === 'not-trusted' ? 'not-trusted' : 'storage-failed',
        })
      }
    })()
  )
})

// Allow public icons and the dedicated finance fallback only. Authenticated
// documents, RSC, API and Next build assets stay on the network.
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') return

  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  const finance = url.pathname.match(FINANCE_PATH)
  const portalEntry = url.pathname === '/' || /^\/[^/]+\/?$/.test(url.pathname)
  if (event.request.mode === 'navigate' && (finance || portalEntry)) {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const shell = finance
          ? finance[1] + '/finance-offline'
          : await self.financeOfflineDb.shell()
        if (
          !shell ||
          (!finance &&
            url.pathname !== '/' &&
            url.pathname.replace(/\/$/, '') + '/finance-offline' !== shell)
        ) {
          return Response.error()
        }
        return (await caches.match(shell, { cacheName: FINANCE_CACHE_NAME })) ?? Response.error()
      })
    )
    return
  }
  if (OFFLINE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches
        .match(event.request, { cacheName: FINANCE_CACHE_NAME })
        .then((response) => response ?? fetch(event.request))
    )
    return
  }
  if (!STATIC_ASSETS.includes(url.pathname)) return

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Clone response for caching
        if (response.ok) {
          const responseClone = response.clone()
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone))
          )
        }
        return response
      })
      .catch(() => {
        // Fallback to cache
        return caches.match(event.request, { cacheName: CACHE_NAME })
      })
  )
})

// Push notification event
self.addEventListener('push', (event) => {
  if (event.data) {
    const data = event.data.json()
    const options = {
      body: data.body,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-192x192.png',
      vibrate: [100, 50, 100],
      data: {
        url: data.url || '/',
      },
    }
    event.waitUntil(self.registration.showNotification(data.title, options))
  }
})

// Notification click event
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(clients.openWindow(event.notification.data.url || '/'))
})
