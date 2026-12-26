import { motion } from 'motion/react'
import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { api, type Session } from '../api'
import { AccountForm } from '../components/AccountForm'
import { Card } from '../components/Card'
import { Farmer } from '../components/Farmer'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, detailIn, formStagger, popIn, spring, stagger } from '../motion'
import { parsePhone } from '../requestForm'
import { homeOf, useSession } from '../session'
import { roles } from '../signInForm'

type PageText = Content['signInPage']

/** The farmer jumps up from behind the card edge. */
const popUp = { hidden: { y: 300 }, shown: { y: 0, transition: spring } }

/** Signing in changes the session. SignInPage then opens the right portal. */
function SignInForm({ page, email }: { page: PageText; email: string }) {
  const { start } = useSession()

  return (
    <AccountForm
      page={page}
      submit={page.signIn}
      fields={[
        { name: 'email', label: page.email, autoComplete: 'username', value: email },
        { name: 'password', label: page.password, autoComplete: 'current-password', autoFocus: email !== '' },
      ]}
      send={async ({ email, password }) => start(await api<Session>('POST', '/auth/login', { email, password }))}
    >
      <motion.p variants={detailIn} className="text-sm text-muted">
        {page.forgot}
      </motion.p>
    </AccountForm>
  )
}

/** Only farmers can create an account. The server always gives it the farmer role. */
function RegisterForm({ page }: { page: PageText }) {
  const { start } = useSession()

  return (
    <AccountForm
      page={page}
      submit={page.register}
      isNewAccount
      fields={[
        { name: 'name', label: page.name, autoComplete: 'name' },
        { name: 'email', label: page.email, autoComplete: 'username' },
        { name: 'phone', label: page.phone, autoComplete: 'tel' },
        { name: 'password', label: page.password, hint: page.passwordHint, autoComplete: 'new-password' },
      ]}
      send={async ({ name, email, phone, password }) => {
        await api('POST', '/auth/register', { name, email, password, ...(phone.trim() && { phone: parsePhone(phone) }) })
        start(await api<Session>('POST', '/auth/login', { email, password }))
      }}
    >
      <motion.p variants={detailIn} className="text-sm text-muted">
        {page.newAccounts}
      </motion.p>
    </AccountForm>
  )
}

export function SignInPage({ text }: { text: Content }) {
  const page = text.signInPage
  const [tab, setTab] = useState<'signIn' | 'register'>('signIn')
  const [demoEmail, setDemoEmail] = useState('')
  const { user } = useSession()
  const { state } = useLocation()

  // Go back to the page that asked for sign-in. It sends people on when it is not theirs.
  if (user) return <Navigate to={user.must_change_password ? homeOf(user) : (state?.from ?? homeOf(user))} replace />

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-24 sm:px-8 sm:pt-10 lg:grid-cols-[1.1fr_1fr]">
      <motion.div variants={cardIn} custom={0.1} initial="hidden" animate="shown" className="card bg-cream p-5 sm:p-8 lg:order-2">
        <motion.h2 variants={detailIn} className="text-2xl font-semibold">
          {page.signIn}
        </motion.h2>

        <motion.div variants={detailIn} role="group" aria-label={page.tabsLabel} className="mt-5 mb-6 grid grid-cols-2 gap-1 rounded-full border border-ink bg-sand p-1">
          {(['signIn', 'register'] as const).map((name) => (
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

        {tab === 'signIn' ? <SignInForm key={demoEmail} page={page} email={demoEmail} /> : <RegisterForm page={page} />}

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
                <button
                  type="button"
                  onClick={() => {
                    setTab('signIn')
                    setDemoEmail(`${role}@dharti.example`)
                  }}
                  className="inline-flex cursor-pointer min-h-11 items-center rounded-full border border-dashed border-ink px-4 text-sm font-semibold transition-colors hover:bg-amber"
                >
                  {page.roles[role].name}
                </button>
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
