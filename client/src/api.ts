import type { Role } from './signInForm'

export type SessionUser = { id: number; name: string; phone: string | null; email: string; role: Role; active: boolean; must_change_password: boolean }
export type Session = { user: SessionUser; csrf_token: string }

/** `code` is the server's error code, or UNREACHABLE when there was no usable answer. */
export class ApiError extends Error {
  readonly code: string
  status = 0
  retryAt = 0
  /** For a list, what is wrong in each row. Rows count from 1. */
  readonly rows: { row: number; message: string }[]
  constructor(code: string, message = code, rows: { row: number; message: string }[] = []) {
    super(message)
    this.code = code
    this.rows = rows
  }
}

// Kept in memory only. After a reload GET /auth/me gives it again. The session itself is in an HttpOnly cookie.
let csrfToken = ''
export const setCsrfToken = (token: string) => (csrfToken = token)

export const endSession = () => signedOut()
let signedOut = () => {}
/** Runs when the server says the session has ended, whatever page asked. */
export const onSignedOut = (run: () => void) => (signedOut = run)

// The last answer of each page, so opening it again within a minute shows it at once while it is read again.
// Any change forgets them all. Signing in and out are changes too, so nobody sees the pages of someone else.
const KEEP_MS = 60_000
const answers = new Map<string, { data: unknown; at: number }>()
let changes = 0
export function forgetAnswers() {
  changes++
  answers.clear()
}
export function lastAnswer<Result>(key: string) {
  const saved = answers.get(key)
  return saved && Date.now() - saved.at < KEEP_MS ? (saved.data as Result) : undefined
}
/** Loads, and keeps the answer unless something changed meanwhile. */
export async function loadAndKeep<Result>(key: string, load: () => Promise<Result>) {
  const before = changes
  const data = await load()
  if (before === changes) answers.set(key, { data, at: Date.now() })
  return data
}

/** Calls the server. Pages and API share one address, so the browser sends the session cookie by itself. */
export async function api<Result>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}, inspect?: true | ((response: Response) => void)): Promise<Result> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    cache: inspect ? 'no-store' : undefined,
    signal: inspect ? AbortSignal.timeout(path.endsWith('/photos') ? 90000 : 25000) : undefined,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken, ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null)
  const answer = await response?.json().catch(() => null)
  if (method !== 'GET' || response?.status === 401) forgetAnswers()

  if (response?.ok && (!inspect || answer !== null)) {
    if (typeof inspect === 'function') inspect(response)
    return answer
  }
  const problem = answer?.error
  if (problem?.code === 'NOT_SIGNED_IN') signedOut()
  const error = new ApiError(problem?.code ?? 'UNREACHABLE', problem?.fields?.[0] ? `${problem.message} ${problem.fields[0].message}` : problem?.message, problem?.problems)
  error.status = response?.status ?? 0
  const wait = response?.headers.get('Retry-After')
  if (wait) error.retryAt = (/^\d+$/.test(wait) ? Date.now() + Number(wait) * 1000 : Date.parse(wait)) || 0
  throw error
}
