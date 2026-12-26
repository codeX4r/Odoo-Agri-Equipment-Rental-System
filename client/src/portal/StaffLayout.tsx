import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { SignOutButton } from '../components/SignOutButton'
import { easeOut } from '../motion'
import { useSession } from '../session'
import type { Role } from '../signInForm'
import { useDocumentLanguage } from '../useDocumentLanguage'
import { demoNow } from './data'
import { FarmerSearch } from './FarmerSearch'
import { menus } from './menus'
import { useStaff } from './staff'

const linkStyle = 'inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline underline-offset-4'

/** Confirms the last change. It stays until it is closed or replaced. */
function SavedNotice() {
  const { notice, clearNotice, t } = useStaff()
  if (!notice) return null

  return (
    <motion.div
      key={`${notice.record}-${notice.details}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: easeOut }}
      className="card fixed inset-x-4 bottom-4 z-40 flex items-center justify-between gap-4 bg-sky px-4 py-2 text-sm sm:left-auto sm:max-w-md print:hidden"
    >
      <p>
        <strong className="font-semibold">
          {t(...notice.action)}: {notice.record}
        </strong>
        <br />
        {t('Demo change. It is lost when you reload.', 'डेमो बदलाव। पेज दोबारा खोलने पर हट जाएगा।')}
      </p>
      <button type="button" onClick={clearNotice} className={linkStyle}>
        {t('Close', 'बंद करें')}
      </button>
    </motion.div>
  )
}

export function StaffLayout({ role, children }: { role: Role; children: ReactNode }) {
  const { language, setLanguage, notice, t, label } = useStaff()
  const { user } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  useDocumentLanguage(language)

  const home = `/portal/${role}`
  const { pathname } = useLocation()
  const isOffice = role === 'manager' || role === 'owner'
  const isSample = isOffice && !menus[role].some(({ path, live }) => live && `${pathname}/`.startsWith(`${home}/${path}/`))
  const account = (
    <>
      {user?.role === 'owner' && (
        <Link to={role === 'owner' ? '/portal/manager' : '/portal/owner'} className={linkStyle}>
          {role === 'owner' ? t('Manager pages', 'मैनेजर के पेज') : t('Owner pages', 'मालिक के पेज')}
        </Link>
      )}
      <Link to="/password" className={linkStyle}>
        {t('Password', 'पासवर्ड')}
      </Link>
      <SignOutButton label={t('Sign out', 'साइन आउट')} failed={t('Not signed out. Try again.', 'साइन आउट नहीं हुआ। फिर कोशिश करें।')} className={linkStyle} />
    </>
  )
  const sampleClock = (
    <>
      {demoNow.toLocaleString(`${language}-IN`, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })}
      <span className="ml-2 rounded-full bg-amber px-2 py-0.5 text-xs font-semibold">{t('Sample data', 'नमूना डेटा')}</span>
    </>
  )

  return (
    <div data-role={role} className="min-h-screen lg:grid lg:grid-cols-[14rem_1fr] lg:grid-rows-[auto_1fr] print:block">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink bg-cream px-4 py-2.5 sm:px-6 lg:col-span-2 print:hidden">
        <Link to={home} className="flex min-h-11 items-center gap-2 text-xl font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-8" />
          Dharti
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs text-white tracking-normal">
            {label(role[0].toUpperCase() + role.slice(1))}
          </span>
        </Link>
        <div className="order-last w-full md:order-none md:mx-auto md:w-80">
          {isOffice ? <FarmerSearch /> : <p className="truncate text-sm font-medium">{user?.name}</p>}
        </div>
        {isSample && <p className="hidden text-right text-sm xl:block">{sampleClock}</p>}
        <div className="flex flex-wrap items-center gap-4 max-lg:ml-auto max-sm:hidden">{account}</div>
        <button
          type="button"
          aria-expanded={menuOpen}
          aria-controls="staff-menu"
          onClick={() => setMenuOpen(!menuOpen)}
          className="min-h-11 cursor-pointer rounded-full border border-ink bg-sand px-4 text-sm font-semibold max-sm:ml-auto lg:hidden"
        >
          {t('Menu', 'मेनू')}
        </button>
      </header>

      <nav
        id="staff-menu"
        aria-label={t('Menu', 'मेनू')}
        className={`${menuOpen ? 'block' : 'hidden'} border-b border-ink bg-sand p-3 lg:block lg:border-r lg:border-b-0 print:hidden`}
      >
        <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:sticky lg:top-3 lg:grid-cols-1">
          {menus[role].map(({ path, name }) => (
            <li key={path}>
              <NavLink
                end={path === ''}
                to={path ? `${home}/${path}` : home}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-11 items-center rounded-lg border border-transparent px-3 text-sm font-medium hover:bg-cream aria-[current=page]:border-ink aria-[current=page]:bg-sky aria-[current=page]:font-semibold"
              >
                {t(...name)}
              </NavLink>
            </li>
          ))}
          <li className="flex flex-wrap gap-x-5 px-3 max-lg:col-span-full lg:mt-2 lg:border-t lg:border-ink/20 lg:pt-2">
            <button type="button" onClick={() => setLanguage(language === 'hi' ? 'en' : 'hi')} className={linkStyle}>
              {t('हिन्दी', 'English')}
            </button>
            <span className="contents sm:hidden">{account}</span>
          </li>
        </ul>
      </nav>

      <main className={`min-w-0 px-4 py-6 sm:px-6 ${notice ? 'pb-28' : ''}`}>
        {isSample && <p className="mb-4 text-sm xl:hidden print:hidden">{sampleClock}</p>}
        <div className="mx-auto max-w-7xl space-y-4">{children}</div>
      </main>
      <div role="status">
        <SavedNotice />
      </div>
    </div>
  )
}
