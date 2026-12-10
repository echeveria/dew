import { useEffect, useState } from 'react'
import { api } from './api.ts'

// Notifications on this device: Web Push through the service worker.
// iPhones allow it only to an app added to the home screen.

export type PushState = 'checking' | 'unsupported' | 'ios-install' | 'blocked' | 'off' | 'on'

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

export async function pushState(): Promise<PushState> {
  if (isIos() && !isStandalone()) return 'ios-install'
  if (!('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await registration()
  const subscription = await reg?.pushManager.getSubscription()
  return subscription && Notification.permission === 'granted' ? 'on' : 'off'
}

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** Asks for permission (it must follow a tap), subscribes, and tells the server. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = await navigator.serviceWorker.ready
  const { key } = await api.pushKey()
  let subscription = await reg.pushManager.getSubscription()
  if (!subscription) subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  await api.addDevice(subscription.toJSON())
  return 'on'
}

/** After signing in, a device already subscribed is tied to the new account. */
export async function syncPush(): Promise<void> {
  const reg = await registration()
  const subscription = await reg?.pushManager.getSubscription()
  if (subscription && Notification.permission === 'granted') await api.addDevice(subscription.toJSON()).catch(() => {})
}

export function usePushState(): [PushState, (next: PushState) => void] {
  const [state, setState] = useState<PushState>('checking')
  useEffect(() => { void pushState().then(setState) }, [])
  return [state, setState]
}
