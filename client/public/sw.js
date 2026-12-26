// Shows breakdown alerts while the website is closed. It stores nothing and changes no requests.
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
