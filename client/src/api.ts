import type { Role } from './signInForm'

export type SessionUser = { id: number; name: string; phone: string | null; email: string; role: Role; active: boolean; must_change_password: boolean }
export type Session = { user: SessionUser; csrf_token: string }

/** `code` is the server's error code, or UNREACHABLE when there was no usable answer. */
export class ApiError extends Error {
  readonly code: string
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

let signedOut = () => {}
/** Runs when the server says the session has ended, whatever page asked. */
export const onSignedOut = (run: () => void) => (signedOut = run)

/** Calls the server. Pages and API share one address, so the browser sends the session cookie by itself. */
export async function api<Result>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}): Promise<Result> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken, ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null)
  const answer = await response?.json().catch(() => null)

  if (response?.ok) return answer
  const problem = answer?.error
  if (problem?.code === 'NOT_SIGNED_IN') signedOut()
  throw new ApiError(problem?.code ?? 'UNREACHABLE', problem?.fields?.[0] ? `${problem.message} ${problem.fields[0].message}` : problem?.message, problem?.problems)
}
