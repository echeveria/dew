/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

// The service worker: keeps the app itself for offline start, shows the
// warnings the server pushes, and opens the point when one is tapped.
declare const self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
self.addEventListener('install', () => { void self.skipWaiting() })
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()) })

interface Message { title: string; body: string; url: string; tag: string }

self.addEventListener('push', event => {
  let message: Message
  try { message = event.data!.json() as Message } catch { return }
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    tag: message.tag,
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    data: { url: message.url }
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url: string = event.notification.data?.url ?? '/'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if ('focus' in client) {
        await (client as WindowClient).navigate(url).catch(() => null)
        return (client as WindowClient).focus()
      }
    }
    return self.clients.openWindow(url)
  })())
})
