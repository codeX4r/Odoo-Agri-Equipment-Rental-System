import { motion } from 'motion/react'
import { Navigate, useNavigate } from 'react-router'
import { api, type Session } from '../api'
import { AccountForm } from '../components/AccountForm'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, detailIn } from '../motion'
import { homeOf, useSession } from '../session'

/** Everyone can change their password here. People with a temporary password come here first. */
export function PasswordPage({ text }: { text: Content }) {
  const { user, start } = useSession()
  const navigate = useNavigate()
  const page = text.signInPage

  if (user === undefined) return null
  if (!user) return <Navigate to="/sign-in" replace state={{ from: '/password' }} />

  return (
    <div className="mx-auto max-w-lg px-4 pt-10 pb-24">
      <Heading as="h1" lines={[page.changePassword]} className="text-center" />
      <motion.div variants={cardIn} custom={0.1} initial="hidden" animate="shown" className="card mt-8 bg-cream p-5 sm:p-8">
        <motion.p variants={detailIn} className="mb-5 text-sm">
          {user.must_change_password ? page.temporaryPassword : page.changePasswordBody}
        </motion.p>
        <AccountForm
          page={page}
          submit={page.savePassword}
          fields={[
            { name: 'password', label: page.currentPassword, autoComplete: 'current-password' },
            { name: 'newPassword', label: page.newPassword, hint: page.passwordHint, autoComplete: 'new-password' },
          ]}
          send={async ({ password, newPassword }) => {
            const session = await api<Session>('POST', '/auth/password', { current_password: password, new_password: newPassword })
            start(session)
            navigate(homeOf(session.user), { replace: true })
          }}
        />
      </motion.div>
    </div>
  )
}
