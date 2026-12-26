import { motion } from 'motion/react'
import { Link } from 'react-router'
import { LanguagePicker } from '../components/LanguagePicker'
import { PillLink } from '../components/PillLink'
import type { Content } from '../content'
import type { Language } from '../languages'
import { easeOut, heroTiming } from '../motion'
import { homeOf, useSession } from '../session'

type HeaderProps = { text: Content; language: Language; setLanguage: (language: Language) => Promise<void> }

export function Header({ text, language, setLanguage }: HeaderProps) {
  const { user } = useSession()

  return (
    <motion.header
      className="relative z-20 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-5 sm:px-8"
      initial={{ opacity: 0, y: -18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: heroTiming.nav, duration: 0.5, ease: easeOut }}
    >
      <Link to="/" className="flex min-h-11 items-center gap-2 text-xl font-semibold tracking-tight">
        <img src="/favicon.svg" alt="" className="size-8" />
        Dharti
      </Link>

      <nav aria-label={text.nav.label} className="hidden rounded-full border border-ink bg-cream px-2 shadow-hard lg:block">
        {text.nav.links.map((link) => (
          <Link key={link.href} to={link.href} className="inline-block px-4 py-2.5 text-sm font-medium hover:underline">
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-1 sm:gap-3">
        <LanguagePicker language={language} onChoose={setLanguage} />
        <Link to={user ? homeOf(user) : '/sign-in'} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold underline underline-offset-4">
          {user ? text.myPortal : text.signIn}
        </Link>
        {/* Phones have no room for this. The hero shows the same button. */}
        <div className="hidden sm:block">
          <PillLink href="/request">{text.request}</PillLink>
        </div>
      </div>
    </motion.header>
  )
}
