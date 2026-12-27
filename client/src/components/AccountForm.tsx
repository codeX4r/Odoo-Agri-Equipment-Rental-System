import { motion } from 'motion/react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError } from '../api'
import type { Content } from '../content'
import { formStagger, spring, stagger } from '../motion'
import { problemFor, validateAccount, type AccountField } from '../signInForm'
import { Field } from './Field'
import { fieldProps } from './fieldProps'
import { SubmitButton } from './SubmitButton'

export type Values = Record<AccountField, string>
type Props = {
  page: Content['signInPage']
  fields: { name: AccountField; label: string; autoComplete: string; hint?: string; half?: boolean; options?: (values: Values) => { value: string; label: string }[] }[]
  submit: string
  isNewAccount?: boolean
  send: (values: Values) => Promise<void>
  children?: ReactNode
}

const inputTypes: Partial<Record<AccountField, string>> = { email: 'email', phone: 'tel', password: 'password', newPassword: 'password' }

/** Sign in, create an account and change a password: check, send, then show what went wrong. Two `half` fields share a row when the card is wide enough. */
export function AccountForm({ page, fields, submit, isNewAccount, send, children }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ name }) => [name, ''])) as Values)
  const [submitted, setSubmitted] = useState(false)
  const [sending, setSending] = useState(false)
  const [visible, setVisible] = useState(false)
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

  function change(name: AccountField, value: string) {
    setValues({ ...values, [name]: value, ...(name === 'state' && { district: '' }) }) // a district belongs to its state
    setProblem(null)
  }

  return (
    <motion.form ref={formRef} variants={stagger(formStagger, 0.1)} initial="hidden" animate="shown" noValidate onSubmit={onSubmit} className="grid gap-x-4 gap-y-4 @sm:grid-cols-2">
      {fields.map(({ name, label, hint, half, autoComplete, options }) => {
        const code = errors[name]
        const error = code && page.errors[code]
        const isPassword = inputTypes[name] === 'password'
        return (
          <div key={name} className={half ? '' : 'col-span-full'}>
            <Field id={name} label={label} hint={hint} error={error}>
              {options ? (
                <select {...fieldProps(name, error)} autoComplete={autoComplete} value={values[name]} onChange={(event) => change(name, event.target.value)}>
                  {options(values).map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <div className={`relative ${isPassword ? '[&>input]:pe-20' : ''}`}>
                  <input
                    {...fieldProps(name, error)}
                    type={isPassword && visible ? 'text' : (inputTypes[name] ?? 'text')}
                    autoComplete={autoComplete}
                    maxLength={name === 'name' || name === 'village' ? 100 : 128}
                    value={values[name]}
                    onChange={(event) => change(name, event.target.value)}
                  />
                  {isPassword && (
                    <button type="button" aria-controls={name} aria-pressed={visible} onClick={() => setVisible(!visible)} className="absolute end-1 top-1.5 bottom-0 min-w-11 cursor-pointer px-3 text-sm font-semibold text-accent">
                      {visible ? page.hide : page.show}
                    </button>
                  )}
                </div>
              )}
            </Field>
          </div>
        )
      })}
      <div className="col-span-full space-y-5">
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
      </div>
    </motion.form>
  )
}
