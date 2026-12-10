import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push'
import { getSetting, setSetting, type Db, type PushRow } from './db.ts'

/** What a notification carries to the service worker in the app. */
export interface Message { title: string; body: string; url: string; tag: string }

export interface Pusher {
  publicKey: string
  /** "gone" means the device unsubscribed: forget it. */
  send(device: PushRow, message: Message): Promise<'sent' | 'gone'>
}

/**
 * Web Push with this server's own VAPID keys, made on first start and kept
 * in the database: new keys would cut off every device already subscribed.
 */
export function webPush(db: Db, subject: string): Pusher {
  let publicKey = getSetting(db, 'vapid_public')
  let privateKey = getSetting(db, 'vapid_private')
  if (!publicKey || !privateKey) {
    const keys = generateVAPIDKeys()
    publicKey = keys.publicKey
    privateKey = keys.privateKey
    setSetting(db, 'vapid_public', publicKey)
    setSetting(db, 'vapid_private', privateKey)
  }
  const vapidDetails = { subject, publicKey, privateKey }
  return {
    publicKey,
    async send(device, message) {
      try {
        await sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
          JSON.stringify(message),
          { vapidDetails, TTL: 12 * 3600, urgency: 'high' }
        )
        return 'sent'
      } catch (error) {
        if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return 'gone'
        throw error
      }
    }
  }
}
