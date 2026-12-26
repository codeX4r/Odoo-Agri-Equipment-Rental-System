import { motion } from 'motion/react'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Card } from '../components/Card'
import { Farmer } from '../components/Farmer'
import { Field } from '../components/Field'
import { fieldProps } from '../components/fieldProps'
import { SubmitButton } from '../components/SubmitButton'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, detailIn, formStagger, popIn, spring, stagger } from '../motion'
import { parsePhone } from '../requestForm'
import { isOneTimeCode, roles, validateStaff } from '../signInForm'

type PageText = Content['signInPage']

/** The farmer jumps up from behind the card edge. */
const popUp = { hidden: { y: 300 }, shown: { y: 0, transition: spring } }

const textButton = 'min-h-11 cursor-pointer text-sm font-semibold underline underline-offset-4'

function Notice({ children }: { children: string }) {
  return (
    <motion.p
      role="status"
      className="rounded-lg border border-ink bg-sky px-4 py-3 text-sm font-medium"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
    >
      {children}
    </motion.p>
  )
}

function StaffForm({ page }: { page: PageText }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [form, setForm] = useState({ login: '', password: '' })
  const [submitted, setSubmitted] = useState(false)
  const [notice, setNotice] = useState<'signIn' | 'reset' | null>(null)
  const errors = submitted ? validateStaff(form) : {}
  const loginError = errors.login && page.errors[errors.login]
  const passwordError = errors.password && page.errors[errors.password]

  function change(name: keyof typeof form, value: string) {
    setForm({ ...form, [name]: value })
    setNotice(null)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)

    const [firstInvalid] = Object.keys(validateStaff(form))
    setNotice(firstInvalid ? null : 'signIn')
    if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus()
  }

  return (
    <motion.form ref={formRef} variants={stagger(formStagger, 0.1)} initial="hidden" animate="shown" noValidate onSubmit={submit} className="space-y-5">
      <Field id="login" label={page.login} error={loginError}>
        <input {...fieldProps('login', loginError)} autoComplete="username" value={form.login} onChange={(event) => change('login', event.target.value)} />
      </Field>
      <Field id="password" label={page.password} error={passwordError}>
        <input
          {...fieldProps('password', passwordError)}
          type="password"
          autoComplete="current-password"
          value={form.password}
          onChange={(event) => change('password', event.target.value)}
        />
      </Field>

      <motion.div variants={detailIn} className="flex flex-wrap items-center justify-between gap-x-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" className="size-5 accent-orange" />
          {page.remember}
        </label>
        <button type="button" onClick={() => setNotice('reset')} className={textButton}>
          {page.forgot}
        </button>
      </motion.div>

      <SubmitButton>{page.signIn}</SubmitButton>
      {notice && <Notice>{page.notices[notice]}</Notice>}
      <motion.p variants={detailIn} className="text-sm text-muted">
        {page.newAccounts}
      </motion.p>
    </motion.form>
  )
}

function FarmerForm({ page }: { page: PageText }) {
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [submitted, setSubmitted] = useState(false)
  const valid = step === 'phone' ? parsePhone(phone) !== null : isOneTimeCode(code)
  const error = submitted && !valid ? page.errors[step] : undefined

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || step === 'code') {
      setSubmitted(true)
      if (!valid) event.currentTarget.querySelector('input')?.focus()
      return
    }

    setSubmitted(false)
    setStep('code')
  }

  function changePhone() {
    setStep('phone')
    setCode('')
    setSubmitted(false)
  }

  if (step === 'phone') {
    return (
      <motion.form key="phone" variants={stagger(formStagger, 0.1)} initial="hidden" animate="shown" noValidate onSubmit={submit} className="space-y-5">
        <Field id="farmerPhone" label={page.phone} hint={page.phoneHint} error={error}>
          <input {...fieldProps('farmerPhone', error)} type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
        </Field>
        <SubmitButton>{page.sendCode}</SubmitButton>
      </motion.form>
    )
  }

  return (
    <motion.form key="code" variants={stagger(formStagger, 0.1)} initial="hidden" animate="shown" noValidate onSubmit={submit} className="space-y-5">
      <Notice>{page.notices.code}</Notice>
      <Field id="code" label={page.code} hint={`${page.codeFor} ${parsePhone(phone)}`} error={error}>
        <input
          {...fieldProps('code', error)}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </Field>
      <SubmitButton>{page.signIn}</SubmitButton>
      {submitted && valid && <Notice>{page.notices.signIn}</Notice>}
      <button type="button" onClick={changePhone} className={textButton}>
        {page.changePhone}
      </button>
    </motion.form>
  )
}

export function SignInPage({ text }: { text: Content }) {
  const page = text.signInPage
  const [tab, setTab] = useState<'staff' | 'farmer'>('staff')

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-24 sm:px-8 sm:pt-10 lg:grid-cols-[1.1fr_1fr]">
      <motion.div variants={cardIn} custom={0.1} initial="hidden" animate="shown" className="card bg-cream p-5 sm:p-8 lg:order-2">
        <motion.h2 variants={detailIn} className="text-2xl font-semibold">
          {page.signIn}
        </motion.h2>

        <motion.div variants={detailIn} role="group" aria-label={page.tabsLabel} className="mt-5 mb-6 grid grid-cols-2 gap-1 rounded-full border border-ink bg-sand p-1">
          {(['staff', 'farmer'] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
              className="relative min-h-11 cursor-pointer rounded-full px-3 text-sm font-semibold"
            >
              {tab === name && <motion.span layoutId="signInTab" transition={spring} className="absolute inset-0 rounded-full border border-ink bg-amber" />}
              <span className="relative">{page.tabs[name]}</span>
            </button>
          ))}
        </motion.div>

        {tab === 'staff' ? <StaffForm page={page} /> : <FarmerForm page={page} />}

        <motion.section variants={stagger(formStagger, 0.4)} className="mt-7 border-t border-ink/15 pt-5">
          <motion.h3 variants={detailIn} className="font-semibold">
            {page.demoTitle}
          </motion.h3>
          <motion.p variants={detailIn} className="mt-1 text-sm text-muted">
            {page.demoBody}
          </motion.p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {roles.map((role) => (
              <motion.li key={role} variants={popIn}>
                <Link
                  to={`/portal/${role}`}
                  className="inline-flex min-h-11 items-center rounded-full border border-dashed border-ink px-4 text-sm font-semibold transition-colors hover:bg-amber"
                >
                  {page.roles[role].name}
                </Link>
              </motion.li>
            ))}
          </ul>
        </motion.section>
      </motion.div>

      <Card as="section" className="relative flex flex-col overflow-hidden bg-amber p-6 sm:p-10">
        <Heading as="h1" lines={page.title} />
        <dl className="mt-6 space-y-2.5">
          {roles.map((role) => (
            <motion.div key={role} variants={detailIn} className="flex gap-2 text-sm sm:text-base">
              <dt className="w-24 shrink-0 font-semibold">{page.roles[role].name}</dt>
              <dd>{page.roles[role].sees}</dd>
            </motion.div>
          ))}
        </dl>
        <div className="mx-auto mt-10 -mb-6 h-56 w-72 sm:-mb-10 lg:mt-auto lg:h-72 lg:w-80">
          <motion.div variants={popUp} className="h-[393px] lg:h-[436px]">
            <Farmer />
          </motion.div>
        </div>
      </Card>
    </div>
  )
}
