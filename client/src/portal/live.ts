import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import { useStaff } from './staff'

/** Reads from the server when the page opens. `reload` reads again and keeps the old answer on screen meanwhile. */
export function useLoad<Result>(path: string, load: () => Promise<Result> = () => api<Result>('GET', path)) {
  const [answer, setAnswer] = useState<{ path: string; data?: Result; error?: unknown }>({ path })
  const [round, setRound] = useState(0)
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })

  useEffect(() => {
    let current = true // an answer for a page that was left is ignored
    latest.current().then(
      (data) => current && setAnswer({ path, data }),
      (error) => current && setAnswer((old) => ({ path, data: old.path === path ? old.data : undefined, error })),
    )
    return () => {
      current = false
    }
  }, [path, round])

  const { data, error } = answer.path === path ? answer : { data: undefined, error: undefined }
  return { data, error, reload: () => setRound((count) => count + 1) }
}

/** Reads again every 20 seconds, for pages that must notice what others do. */
export function useRefresh(reload: () => void) {
  const latest = useRef(reload)
  useEffect(() => {
    latest.current = reload
  })
  useEffect(() => {
    const timer = setInterval(() => latest.current(), 20_000)
    return () => clearInterval(timer)
  }, [])
}

// crypto.randomUUID needs HTTPS. This also works on a phone that opens the site by its local address.
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')

/**
 * Sends one change at a time. Pressing the button again after a lost connection sends the same key,
 * so the server does the work only once. `send` answers undefined when it failed.
 */
export function useSend() {
  const attempt = useRef({ request: '', key: '' })
  const sending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)

  async function send<Result>(path: string, body: unknown, { method = 'POST', version }: { method?: string; version?: number } = {}) {
    if (sending.current) return undefined
    const request = JSON.stringify([method, path, body, version])
    if (attempt.current.request !== request) attempt.current = { request, key: newKey() }

    sending.current = true
    setBusy(true)
    setFailure(null)
    try {
      const result = await api<Result>(method, path, body, {
        'Idempotency-Key': attempt.current.key,
        ...(version !== undefined && { 'If-Match': `"${version}"` }),
      })
      attempt.current = { request: '', key: '' }
      return result
    } catch (error) {
      setFailure(error)
      return undefined
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  return { send, busy, failure }
}

/** Server words such as "awaiting_approval" as the values used in labels.ts, such as "Awaiting approval". */
export const named = (value: string) => value[0].toUpperCase() + value.slice(1).replaceAll('_', ' ')
export const isCode = (error: unknown, code: string) => error instanceof ApiError && error.code === code
/** A date and time typed in India, for the server. */
export const fromLocalTime = (value: string) => `${value}:00+05:30`
export const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** The day of a time, or a day some days later, as YYYY-MM-DD in India. */
export const dayInIndia = (time: string | number) => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
export const addDays = (day: string, count: number) => dayInIndia(Date.parse(`${day}T12:00:00+05:30`) + count * 86_400_000)

export function useDates() {
  const { language } = useStaff()
  const show = (value: string, options: Intl.DateTimeFormatOptions) => new Date(value).toLocaleString(`${language}-IN`, { timeZone: 'Asia/Kolkata', ...options })

  return {
    /** "26 Dec, 6:00 am" */
    when: (time: string | null) => (time ? show(time, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '-'),
    clock: (time: string) => show(time, { hour: 'numeric', minute: '2-digit' }),
    /** For a date, or the day of a time: "Sat, 26 Dec" */
    date: (day: string) => show(day, { weekday: 'short', day: 'numeric', month: 'short' }),
  }
}
