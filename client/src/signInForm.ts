import { parsePhone } from './requestForm.ts'

export type Role = 'owner' | 'manager' | 'mechanic' | 'operator' | 'farmer'

export type AccountField = 'name' | 'email' | 'phone' | 'state' | 'district' | 'village' | 'password' | 'newPassword'
export type AccountError = 'required' | 'email' | 'phone' | 'short' | 'same'
export type AccountForm = Partial<Record<AccountField, string>>

/** Same limit as the server. */
export const shortestPassword = 10

/** Checks only the fields that are on the form, in the order they are shown. */
export function validateAccount(form: AccountForm, isNewAccount = false) {
  const errors: Partial<Record<AccountField, AccountError>> = {}
  const { name, email, phone, password, newPassword } = form

  if (name !== undefined && !name.trim()) errors.name = 'required'
  if (email !== undefined) {
    if (!email.trim()) errors.email = 'required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'email'
  }
  if (phone !== undefined && !parsePhone(phone)) errors.phone = phone.trim() ? 'phone' : 'required'
  for (const place of ['village', 'state', 'district'] as const) if (form[place] !== undefined && !form[place].trim()) errors[place] = 'required'
  if (password !== undefined) {
    if (!password) errors.password = 'required'
    else if (isNewAccount && password.length < shortestPassword) errors.password = 'short'
  }
  if (newPassword !== undefined) {
    if (!newPassword) errors.newPassword = 'required'
    else if (newPassword.length < shortestPassword) errors.newPassword = 'short'
    else if (newPassword === password) errors.newPassword = 'same'
  }

  return errors
}

const problems = {
  WRONG_LOGIN: 'wrongLogin',
  WRONG_PASSWORD: 'wrongPassword',
  ALREADY_EXISTS: 'exists',
  TOO_MANY_ATTEMPTS: 'tooMany',
  INVALID_INPUT: 'invalid',
} as const

/** Which message to show for a server error code. */
export const problemFor = (code: string) => problems[code as keyof typeof problems] ?? 'unavailable'
