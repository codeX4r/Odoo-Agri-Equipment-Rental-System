import { parsePhone, withLatinDigits } from './requestForm.ts'

export const roles = ['owner', 'manager', 'mechanic', 'operator', 'farmer'] as const
export type Role = (typeof roles)[number]

export type StaffForm = { login: string; password: string }
export type StaffErrors = Partial<Record<keyof StaffForm, 'required' | 'login'>>

const looksLikeEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)

export function validateStaff({ login, password }: StaffForm): StaffErrors {
  const errors: StaffErrors = {}

  if (!login.trim()) errors.login = 'required'
  else if (!parsePhone(login) && !looksLikeEmail(login.trim())) errors.login = 'login'
  if (!password) errors.password = 'required'

  return errors
}

export const isOneTimeCode = (input: string) => /^\d{4}$/.test(withLatinDigits(input).trim())
