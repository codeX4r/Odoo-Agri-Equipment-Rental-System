import { motion } from 'motion/react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../api'
import type { Content } from '../content'
import { formStagger, spring, stagger } from '../motion'
import { problemFor, validateAccount, type AccountField } from '../signInForm'
import { Field } from './Field'
import { fieldProps } from './fieldProps'
import { SubmitButton } from './SubmitButton'

type Values = Record<AccountField, string>
type Props = {
  page: Content['signInPage']
  fields: { name: AccountField; label: string; autoComplete: string; hint?: string; value?: string; autoFocus?: boolean }[]
  submit: string
  isNewAccount?: boolean
  send: (values: Values) => Promise<void>
  children?: ReactNode
}

const inputTypes: Partial<Record<AccountField, string>> = { email: 'email', phone: 'tel', password: 'password', newPassword: 'password' }

/** Sign in, create an account and change a password: check, send, then show what went wrong. */
export function AccountForm({ page, fields, submit, isNewAccount, send, children }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ name, value }) => [name, value ?? ''])) as Values)
  const [submitted, setSubmitted] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<ReturnType<typeof problemFor> | null>(null)
  const errors = submitted ? validateAccount(values, isNewAccount) : {}

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (sending) return
    setSubmitted(true)
    setProblem(null)

    const [firstInvalid] = Object.keys(validateAccount(values, isNewAccount))
    if (firstInvalid) return formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus()

    setSending(true)
    try {
      await send(values)
    } catch (error) {
      setProblem(problemFor(error instanceof ApiError ? error.code : ''))
    } finally {
      setSending(false)
    }
  }

  return (
    <motion.form ref={formRef} variants={stagger(formStagger, 0.1)} initial="hidden" animate="shown" noValidate onSubmit={onSubmit} className="space-y-5">
      {fields.map(({ name, label, hint, autoComplete, autoFocus }) => {
        const code = errors[name]
        const error = code && page.errors[code]
        return (
          <Field key={name} id={name} label={label} hint={hint} error={error}>
            <input
              {...fieldProps(name, error)}
              type={inputTypes[name] ?? 'text'}
              autoComplete={autoComplete}
              autoFocus={autoFocus}
              maxLength={name === 'name' ? 100 : 128}
              value={values[name]}
              onChange={(event) => {
                setValues({ ...values, [name]: event.target.value })
                setProblem(null)
              }}
            />
          </Field>
        )
      })}
      <SubmitButton disabled={sending}>{sending ? page.sending : submit}</SubmitButton>
      {problem && (
        <motion.p
          role="alert"
          className="rounded-lg border-2 border-error bg-white px-4 py-3 text-sm font-semibold text-error"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={spring}
        >
          {page.problems[problem]}
        </motion.p>
      )}
      {children}
    </motion.form>
  )
}
