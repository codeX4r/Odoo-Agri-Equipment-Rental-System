import { useEffect, useState } from 'react'
import { api } from '../../api'
import { useStaff } from '../staff'
import { Button, Panel } from '../ui'

const canAlert = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0))

/** Breakdown alerts on this phone, also while the website is closed. Hidden when the server or the browser cannot do it. */
export function ClosedAlerts() {
  const { t } = useStaff()
  const [key, setKey] = useState<string | null>(null)
  const [state, setState] = useState<'on' | 'off' | 'blocked' | 'failed'>('off')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!canAlert) return
    let current = true
    void Promise.all([api<{ key: string | null }>('GET', '/push'), navigator.serviceWorker.getRegistration('/sw.js').then((worker) => worker?.pushManager.getSubscription())]).then(
      ([answer, subscription]) => {
        if (!current) return
        setKey(answer.key)
        setState(subscription ? 'on' : Notification.permission === 'denied' ? 'blocked' : 'off')
        if (subscription && answer.key) void api('POST', '/push', subscription.toJSON()).catch(() => {}) // a shared phone now alerts this mechanic
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [])
  if (!key) return null

  async function turnOn() {
    if ((await Notification.requestPermission()) !== 'granted') return setState('blocked')
    await navigator.serviceWorker.register('/sw.js')
    const worker = await navigator.serviceWorker.ready
    const subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key!) })
    await api('POST', '/push', subscription.toJSON())
    setState('on')
  }
  async function turnOff() {
    const subscription = await (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription()
    if (subscription) {
      await api('POST', '/push/off', { endpoint: subscription.endpoint })
      await subscription.unsubscribe()
    }
    setState('off')
  }
  function change() {
    setBusy(true)
    void (state === 'on' ? turnOff() : turnOn()).catch(() => setState('failed')).finally(() => setBusy(false))
  }

  return (
    <Panel className="flex flex-wrap items-center justify-between gap-3 bg-sky px-4 py-3">
      <p role="status" className="text-sm font-medium">
        {state === 'on'
          ? t('Breakdowns alert you on this device, even when this page is closed.', 'यह पेज बंद हो, तब भी मशीन ख़राब होने की सूचना इस फ़ोन पर आएगी।')
          : state === 'blocked'
            ? t('Alerts are blocked. Allow notifications for this site in the browser settings.', 'सूचनाएँ बंद हैं। ब्राउज़र की सेटिंग में इस साइट की सूचनाएँ चालू करें।')
            : state === 'failed'
              ? t('Alerts could not be turned on. Try again.', 'सूचनाएँ चालू नहीं हुईं। फिर कोशिश करें।')
              : t('Get told about a breakdown even when this page is closed.', 'यह पेज बंद हो, तब भी मशीन ख़राब होने की सूचना पाएँ।')}
      </p>
      {state !== 'blocked' && (
        <Button look="plain" disabled={busy} onClick={change}>
          {state === 'on' ? t('Turn off', 'बंद करें') : t('Turn on alerts', 'सूचनाएँ चालू करें')}
        </Button>
      )}
    </Panel>
  )
}
