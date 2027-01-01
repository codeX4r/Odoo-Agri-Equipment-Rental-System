// Existing breakdown notifications share the registration with the operator shell.
self.addEventListener('push', (event) => {
  const { title, body, url } = event.data?.json() ?? {}
  if (!title) return
  event.waitUntil(self.registration.showNotification(title, { body, icon: '/favicon.svg', data: { url }, tag: url, requireInteraction: true }))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url ?? '/', self.location.origin)
  if (target.origin !== self.location.origin) return
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (pages) => {
      const page = pages[0]
      if (!page) return self.clients.openWindow(target.href)
      await page.focus()
      return page.navigate(target.href)
    }),
  )
})

// The production build supplies only public files. API and other navigations pass through.
const operatorBuild = null
if (operatorBuild) {
  const prefix = 'dharti-operator-'
  const name = prefix + operatorBuild.version
  const shell = '/index.html'
  self.addEventListener('install', event => {
    event.waitUntil(caches.open(name).then(cache =>
      cache.addAll(operatorBuild.assets.map(path => new Request(path, { cache: 'reload', credentials: 'omit' }))),
    ))
  })
  self.addEventListener('activate', event => {
    event.waitUntil((async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      }
      await self.clients.claim()
    })())
  })
  self.addEventListener('fetch', event => {
    const request = event.request
    const url = new URL(request.url)
    if (url.origin !== self.location.origin || request.method !== 'GET') return
    if (request.mode === 'navigate' && /^\/portal\/(operator|farmer|mechanic)(\/|$)/.test(url.pathname)) {
      event.respondWith((async () => {
        try {
          const response = await fetch(request)
          if (response.status < 500) return response
        } catch { /* use the complete last installed version */ }
        return (await caches.open(name)).match(shell)
      })())
    } else if ((url.pathname.startsWith('/assets/') || url.pathname === '/favicon.svg') && operatorBuild.assets.includes(url.pathname) && !url.search) {
      event.respondWith(caches.open(name).then(async cache => await cache.match(request) || fetch(request)))
    }
  })
  self.addEventListener('sync', event => {
    if (event.tag === 'field-sync') event.waitUntil(self.clients.matchAll({ type: 'window' }).then(tabs => {
      for (const tab of tabs) tab.postMessage('field-sync')
    }))
  })
}
