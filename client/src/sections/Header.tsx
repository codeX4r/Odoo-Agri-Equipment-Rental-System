import { Menu, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Brand } from '../components/Brand'
import { LanguagePicker } from '../components/LanguagePicker'
import { PillLink } from '../components/PillLink'
import type { Content } from '../content'
import type { Language } from '../languages'
import { easeOut, heroTiming } from '../motion'
import { homeOf, useSession } from '../session'

type HeaderProps = { text: Content; language: Language; setLanguage: (language: Language) => Promise<void> }

const SPACE_BETWEEN = 20
const menuLink = 'flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-sand'

/** Words are much longer in some languages, so the links are measured. Where they do not fit on one line, a menu button takes their place. */
export function Header({ text, language, setLanguage }: HeaderProps) {
  const { user } = useSession()
  const row = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const [fits, setFits] = useState(false)
  const [open, setOpen] = useState(false)

  useLayoutEffect(() => {
    const [brand, side] = [row.current!.firstElementChild!, row.current!.lastElementChild!]
    const measure = () => {
      const menu = side.querySelector('[data-menu]')?.getBoundingClientRect().width ?? 0
      setFits(brand.scrollWidth + nav.current!.offsetWidth + side.scrollWidth - menu + 2 * SPACE_BETWEEN <= row.current!.clientWidth)
    }
    const watcher = new ResizeObserver(measure)
    for (const part of [row.current!, nav.current!, side]) watcher.observe(part)
    return () => watcher.disconnect()
  }, [])

  const account = { to: user ? homeOf(user) : '/sign-in', label: user ? text.myPortal : text.signIn }

  return (
    <motion.header
      className="relative z-20 mx-auto max-w-[100rem] px-4 py-5 sm:px-8"
      initial={{ opacity: 0, y: -18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: heroTiming.nav, duration: 0.5, ease: easeOut }}
    >
      <div ref={row} className="relative flex items-center justify-between gap-3">
        <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2">
          <Brand />
        </Link>

        <nav ref={nav} aria-label={text.nav.label} className={`flex rounded-full border border-ink bg-cream px-2 whitespace-nowrap shadow-hard ${fits ? '' : 'invisible fixed'}`}>
          {text.nav.links.map((link) => (
            <Link key={link.href} to={link.href} className="px-3 py-2.5 text-sm font-medium hover:underline xl:px-3.5">
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap sm:gap-3">
          <LanguagePicker language={language} onChoose={setLanguage} />
          <Link to={account.to} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold underline underline-offset-4 max-sm:hidden">
            {account.label}
          </Link>
          <div className="max-lg:hidden">
            <PillLink href="/request">{text.request}</PillLink>
          </div>
          {!fits && (
            <div
              data-menu
              onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
              onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
            >
              <button
                type="button"
                aria-expanded={open}
                aria-controls="site-menu"
                aria-label={text.nav.menu}
                onClick={() => setOpen(!open)}
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-ink bg-white"
              >
                {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
              </button>
              {open && (
                <div id="site-menu" tabIndex={-1} onClick={() => setOpen(false)} className="absolute end-0 top-full mt-2 w-64 max-w-full rounded-card border border-ink bg-white p-1.5 whitespace-normal shadow-xl shadow-ink/15">
                  {text.nav.links.map((link) => (
                    <Link key={link.href} to={link.href} className={menuLink}>
                      {link.label}
                    </Link>
                  ))}
                  <Link to={account.to} className={`${menuLink} sm:hidden`}>
                    {account.label}
                  </Link>
                  <Link to="/request" className={`${menuLink} bg-orange font-semibold hover:bg-amber lg:hidden`}>
                    {text.request}
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.header>
  )
}
