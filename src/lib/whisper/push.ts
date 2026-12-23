import {useCallback, useEffect, useState} from 'react'
import {useLingui} from '@lingui/react'

import {useWhisperFetch, WHISPER_URL} from '#/lib/whisper/api'
import {useSession} from '#/state/session'

/**
 * Whisper notifications on the web (Web Push). Works in Chrome/Android in the
 * browser, and on iPhone once Viskoé is added to the home screen.
 */
export type PushState =
  | 'unsupported' // this browser can't receive push
  | 'needs-install' // iPhone/iPad in Safari: add to home screen first
  | 'default' // not asked yet
  | 'granted'
  | 'denied'

function isIos() {
  return (
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
  )
}

function isStandalone() {
  return (
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as unknown as {standalone?: boolean}).standalone === true)
  )
}

function currentState(): PushState {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported'
  }
  if (!('PushManager' in window) || !('Notification' in window)) {
    return isIos() && !isStandalone() ? 'needs-install' : 'unsupported'
  }
  return Notification.permission
}

function keyBytes(b64url: string) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

export function useWhisperPush() {
  const call = useWhisperFetch()
  const {currentAccount} = useSession()
  const {i18n} = useLingui()
  const [state, setState] = useState<PushState>(currentState)

  const register = useCallback(async () => {
    const reg = await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      const res = await fetch(`${WHISPER_URL}/push/key`)
      const {key} = (await res.json()) as {key: string}
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key),
      })
    }
    await call('POST', '/push/subscribe', {
      subscription: sub.toJSON(),
      lang: i18n.locale,
    })
  }, [call, i18n.locale])

  // Must run from a tap (browsers only ask for permission after a tap).
  const enable = useCallback(async () => {
    const result = await Notification.requestPermission()
    setState(result)
    if (result === 'granted') await register()
  }, [register])

  // Already allowed: make sure this device is linked to the signed-in
  // account and its language is current.
  useEffect(() => {
    if (state === 'granted' && currentAccount) {
      register().catch(() => {})
    }
  }, [state, currentAccount, register])

  return {state, enable}
}

/** Clears the app icon's badge when Whispers are opened in the app. */
export function clearAppBadge() {
  const nav = navigator as unknown as {clearAppBadge?: () => Promise<void>}
  nav.clearAppBadge?.().catch(() => {})
}
