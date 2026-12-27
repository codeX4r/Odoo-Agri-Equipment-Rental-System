import { CalendarDays, ChevronDown, Menu, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { Brand } from '../components/Brand'
import { LanguagePicker } from '../components/LanguagePicker'
import { SignOutButton } from '../components/SignOutButton'
import { useSession } from '../session'
import type { Role } from '../signInForm'
import { useDocumentLanguage } from '../useDocumentLanguage'
import { SavedFarmerOnly } from './farmer/SavedFarmerOnly'
import { FarmerSearch } from './FarmerSearch'
import { menuIcons } from './icons'
import { todayInIndia, useDates } from './live'
import { menus } from './menus'
import { useStaff } from './staff'
import { Weather } from './Weather'

const accountLink = 'flex min-h-10 w-full cursor-pointer items-center rounded-lg px-3 text-start text-sm font-medium hover:bg-cream'
const initialsOf = (name = '') => name.split(' ').slice(0, 2).map((word) => [...word][0]).join('')

export function StaffLayout({ role, children }: { role: Role; children: ReactNode }) {
  const { language, setLanguage, t, label } = useStaff()
  const { date } = useDates()
  const { user } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const account = useRef<HTMLDivElement>(null)
  useDocumentLanguage(language)

  const home = `/portal/${role}`
  const isOffice = role === 'manager' || role === 'owner'

  return (
    <div data-role={role} className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] print:block">
      <header className="z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink/25 bg-cream px-4 py-2.5 sm:px-6 lg:sticky lg:top-0 lg:col-span-2 print:hidden">
        <Link to={home} className="flex min-h-11 items-center gap-2">
          <Brand />
          <span className="rounded-full border border-ink/20 bg-sky px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap max-md:hidden">{label(role[0].toUpperCase() + role.slice(1))}</span>
        </Link>
        <div className="max-lg:order-last max-lg:w-full lg:ms-4 lg:w-64 xl:ms-8 xl:w-96">{isOffice && <FarmerSearch />}</div>
        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          <span className="flex items-center gap-2 pe-1 text-sm font-medium whitespace-nowrap text-muted max-xl:hidden">
            <CalendarDays aria-hidden className="size-4" />
            {date(todayInIndia())}
          </span>
          <LanguagePicker language={language} onChoose={setLanguage} />
          <button type="button" popoverTarget="account" aria-label={t('Your account', 'आपका खाता')} className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink/60 bg-white p-1 transition-colors sm:pe-2.5 hover:border-ink">
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-amber text-xs font-semibold uppercase">
              {initialsOf(user?.name)}
            </span>
            <ChevronDown aria-hidden className="size-4 max-sm:hidden" />
          </button>
          <div ref={account} id="account" popover="auto" onClick={() => account.current?.hidePopover()} className="calendar fixed inset-auto top-15 end-4 m-0 w-60 sm:end-6 rounded-card border border-ink bg-white p-1.5 text-ink shadow-xl shadow-ink/15">
            <p className="mb-1.5 border-b border-ink/12 px-3 pt-1.5 pb-3 text-sm">
              <span className="block font-semibold">{user?.name}</span>
              <span className="text-muted">{user && label(user.role[0].toUpperCase() + user.role.slice(1))}</span>
            </p>
            {user?.role === 'owner' && (
              <Link to={role === 'owner' ? '/portal/manager' : '/portal/owner'} className={accountLink}>
                {role === 'owner' ? t('Manager pages', 'मैनेजर के पेज') : t('Owner pages', 'मालिक के पेज')}
              </Link>
            )}
            <Link to="/password" className={accountLink}>
              {t('Password', 'पासवर्ड')}
            </Link>
            {/* Stays open, so a failed sign-out can say so. */}
            <div onClick={(event) => event.stopPropagation()}>
              <SignOutButton label={t('Sign out', 'साइन आउट')} failed={t('Not signed out. Try again.', 'साइन आउट नहीं हुआ। फिर कोशिश करें।')} className={accountLink} />
            </div>
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="staff-menu"
            aria-label={t('Menu', 'मेनू')}
            onClick={() => setMenuOpen(!menuOpen)}
            className="grid size-11 cursor-pointer place-items-center rounded-full border border-ink/60 bg-white lg:hidden"
          >
            {menuOpen ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          </button>
        </div>
      </header>

      <nav
        id="staff-menu"
        aria-label={t('Menu', 'मेनू')}
        className={`${menuOpen ? 'block' : 'hidden'} border-b border-ink/25 bg-sand/60 p-3 lg:block lg:border-e lg:border-b-0 print:hidden`}
      >
        {/* On a low screen the menu and the weather scroll together, so neither covers the other. */}
        <div className="lg:sticky lg:top-19 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto">
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {menus[role].map(({ path, name }) => {
              const Icon = menuIcons[role][path]
              const item = (
                <li key={path}>
                  <NavLink
                    end={path === ''}
                    to={path ? `${home}/${path}` : home}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-11 items-center gap-3 rounded-lg border border-transparent px-3 text-sm font-medium transition-colors hover:bg-white/70 aria-[current=page]:border-ink/60 aria-[current=page]:bg-sky aria-[current=page]:font-semibold lg:min-h-10"
                  >
                    <Icon aria-hidden strokeWidth={1.7} className="size-4.5 shrink-0" />
                    {t(...name)}
                  </NavLink>
                </li>
              )
              return role === 'farmer' && path === 'schemes' ? <SavedFarmerOnly key={path}>{item}</SavedFarmerOnly> : item
            })}
          </ul>
          <Weather role={role} onLeave={() => setMenuOpen(false)} />
        </div>
      </nav>

      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl space-y-5">{children}</div>
      </main>
    </div>
  )
}
