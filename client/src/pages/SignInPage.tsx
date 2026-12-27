import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { api, type Session } from '../api'
import { AccountForm, type Values } from '../components/AccountForm'
import { Card } from '../components/Card'
import { Farmer } from '../components/Farmer'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, detailIn, spring } from '../motion'
import { parsePhone } from '../requestForm'
import { homeOf, useSession } from '../session'
import type { Places } from '../portal/farmer/PlaceInputs'

type PageText = Content['signInPage']

/** The farmer jumps up from behind the card edge. */
const popUp = { hidden: { y: 300 }, shown: { y: 0, transition: spring } }

/** Signing in changes the session. SignInPage then opens the right portal. */
function SignInForm({ page }: { page: PageText }) {
  const { start } = useSession()

  return (
    <AccountForm
      page={page}
      submit={page.signIn}
      fields={[
        { name: 'email', label: page.email, autoComplete: 'username' },
        { name: 'password', label: page.password, autoComplete: 'current-password' },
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
  const [places, setPlaces] = useState<Places['items'] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    api<Places>('GET', '/places').then(
      ({ items }) => setPlaces(items),
      () => setFailed(true),
    )
  }, [])
  const districtsOf = ({ state }: Values) => places?.find((place) => place.state === state)?.districts ?? []

  return (
    <AccountForm
      page={page}
      submit={page.register}
      isNewAccount
      fields={[
        { name: 'name', label: page.name, half: true, autoComplete: 'name' },
        { name: 'email', label: page.email, half: true, autoComplete: 'username' },
        { name: 'phone', label: page.phone, half: true, autoComplete: 'tel' },
        { name: 'village', label: page.village, half: true, autoComplete: 'address-level2' },
        { name: 'state', label: page.state, half: true, autoComplete: 'address-level1', options: () => [{ value: '', label: page.chooseState }, ...(places ?? []).map(({ state }) => ({ value: state, label: state }))] },
        {
          name: 'district',
          label: page.district,
          half: true,
          autoComplete: 'off',
          options: (values) => [{ value: '', label: values.state ? page.chooseDistrict : page.stateFirst }, ...districtsOf(values).map(({ id, name }) => ({ value: String(id), label: name }))],
        },
        { name: 'password', label: page.password, hint: page.passwordHint, autoComplete: 'new-password' },
      ]}
      send={async ({ name, email, phone, district, village, password }) => {
        await api('POST', '/auth/register', { name, email, password, phone: parsePhone(phone), village, district_id: Number(district) })
        start(await api<Session>('POST', '/auth/login', { email, password }))
      }}
    >
      <motion.p variants={detailIn} className="text-sm text-muted">
        {page.newAccounts}
      </motion.p>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-error">
          {page.problems.unavailable}
        </p>
      )}
    </AccountForm>
  )
}

export function SignInPage({ text }: { text: Content }) {
  const page = text.signInPage
  const [tab, setTab] = useState<'signIn' | 'register'>('signIn')
  const { user } = useSession()
  const { state } = useLocation()

  // Go back to the page that asked for sign-in. It sends people on when it is not theirs.
  if (user) return <Navigate to={user.must_change_password ? homeOf(user) : (state?.from ?? homeOf(user))} replace />

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-24 sm:px-8 sm:pt-10 lg:grid-cols-[1fr_1.15fr]">
      <motion.div variants={cardIn} custom={0.1} initial="hidden" animate="shown" className="card @container bg-cream p-5 sm:p-8 lg:order-2">
        <motion.h2 variants={detailIn} className="text-2xl font-semibold">
          {tab === 'signIn' ? page.signIn : page.register}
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

        {tab === 'signIn' ? <SignInForm page={page} /> : <RegisterForm page={page} />}
      </motion.div>

      <Card as="section" className="relative flex flex-col overflow-hidden bg-amber p-6 sm:p-10">
        <Heading as="h1" lines={page.title} />
        <motion.p variants={detailIn} className="mt-4 max-w-md sm:text-lg">
          {page.body}
        </motion.p>
        <div className={`mx-auto mt-8 -mb-6 h-56 w-72 max-w-full sm:-mb-10 lg:mt-auto ${tab === 'register' ? 'lg:h-[26rem] lg:w-[27rem]' : 'lg:h-72 lg:w-80'}`}>
          <motion.div variants={popUp} className={`h-[393px] ${tab === 'register' ? 'lg:h-[590px]' : 'lg:h-[436px]'}`}>
            <Farmer />
          </motion.div>
        </div>
      </Card>
    </div>
  )
}
