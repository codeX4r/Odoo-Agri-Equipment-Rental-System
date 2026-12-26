import { ArrowUpRight, CalendarDays, Languages, Menu, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { SignOutButton } from '../components/SignOutButton'
import { useSession } from '../session'
import type { Role } from '../signInForm'
import { useDocumentLanguage } from '../useDocumentLanguage'
import type { Words } from './data'
import { FarmerSearch } from './FarmerSearch'
import { menuIcons } from './icons'
import { todayInIndia, useDates } from './live'
import { menus } from './menus'
import { useStaff } from './staff'

/** The yellow card under the menu: what each role reaches for most. `path` is also in the menu or on a page. */
const shortcuts: Record<Role, { title: Words; button: Words; path: string; icon: string }> = {
  manager: { title: ['A farmer on the phone?', 'किसान फ़ोन पर हैं?'], button: ['New booking', 'नई बुकिंग'], path: 'bookings/new', icon: 'bookings' },
  owner: { title: ['See the season on one page', 'पूरा सीज़न एक पेज पर'], button: ['Open reports', 'रिपोर्ट खोलें'], path: 'reports', icon: 'reports' },
  mechanic: { title: ['A machine broke down?', 'मशीन ख़राब हुई?'], button: ['Report it', 'सूचना दें'], path: 'tickets', icon: 'tickets' },
  operator: { title: ['Need a day off?', 'छुट्टी चाहिए?'], button: ['Ask for leave', 'छुट्टी माँगें'], path: 'leave', icon: 'leave' },
  farmer: { title: ['Need a machine?', 'मशीन चाहिए?'], button: ['Ask for one', 'मशीन मँगाएँ'], path: 'request', icon: 'request' },
}

const chipStyle = 'flex min-h-11 items-center gap-2 bg-sand px-3 text-sm font-medium whitespace-nowrap'
const accountLink = 'flex min-h-11 w-full cursor-pointer items-center px-4 text-left text-sm font-medium hover:bg-sand'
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
  const shortcut = shortcuts[role]
  const ShortcutIcon = menuIcons[role][shortcut.icon]

  return (
    <div data-role={role} className="min-h-screen bg-cream text-ink lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] print:block">
      <aside className="border-ink/12 max-lg:border-b lg:border-r print:hidden">
        <div className="flex flex-col lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-7 lg:pt-6 lg:pb-5">
            <Link to={home} className="flex min-h-11 items-baseline gap-2">
              <span className="text-3xl font-medium tracking-tighter">Dharti</span>
              <span className="text-xs font-semibold text-accent">{label(role[0].toUpperCase() + role.slice(1))}</span>
            </Link>
            <button type="button" aria-expanded={menuOpen} aria-controls="staff-menu" onClick={() => setMenuOpen(!menuOpen)} className={`${chipStyle} cursor-pointer lg:hidden`}>
              {menuOpen ? <X aria-hidden className="size-4" /> : <Menu aria-hidden className="size-4" />}
              {t('Menu', 'मेनू')}
            </button>
          </div>

          <nav id="staff-menu" aria-label={t('Menu', 'मेनू')} className={`${menuOpen ? 'block' : 'hidden'} px-2 pb-4 sm:px-4 lg:block`}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1">
              {menus[role].map(({ path, name }) => {
                const Icon = menuIcons[role][path]
                return (
                  <li key={path}>
                    <NavLink
                      end={path === ''}
                      to={path ? `${home}/${path}` : home}
                      onClick={() => setMenuOpen(false)}
                      className="group flex min-h-11 items-center gap-3 px-3 text-sm font-medium text-muted hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink lg:min-h-10"
                    >
                      <Icon aria-hidden strokeWidth={1.7} className="size-[1.125rem] shrink-0 text-accent group-aria-[current=page]:fill-accent/35" />
                      {t(...name)}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </nav>

          {/* Hidden on short screens, where the menu needs the room. */}
          <div className="relative mx-4 mt-auto mb-4 hidden shrink-0 bg-amber p-4 pt-9 text-center lg:[@media(min-height:57rem)]:block">
            <span className="absolute -top-5 left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-full border border-ink bg-cream shadow-[-3px_2px_0_var(--color-ink)]">
              <ShortcutIcon aria-hidden className="size-5" />
            </span>
            <p className="text-lg leading-snug font-medium text-balance">{t(...shortcut.title)}</p>
            <Link to={`${home}/${shortcut.path}`} className="mt-3 flex min-h-10 items-center justify-between bg-cream px-3 text-sm font-semibold hover:bg-white">
              {t(...shortcut.button)}
              <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      </aside>

      <div className="isolate min-w-0">
        <header className="relative z-10 flex items-center gap-2 px-4 py-3 sm:px-6 lg:px-8 lg:py-5 print:hidden">
          <div className="min-w-0 flex-1">
            <div className="max-w-sm">{isOffice ? <FarmerSearch /> : <p className="truncate text-sm font-medium">{user?.name}</p>}</div>
          </div>
          <span className={`${chipStyle} max-md:hidden`}>
            <CalendarDays aria-hidden className="size-4 text-accent" />
            {date(todayInIndia())}
          </span>
          <button type="button" onClick={() => setLanguage(language === 'hi' ? 'en' : 'hi')} className={`${chipStyle} cursor-pointer hover:bg-amber`}>
            <Languages aria-hidden className="size-4 text-accent max-sm:hidden" />
            {t('हिन्दी', 'English')}
          </button>
          <button type="button" popoverTarget="account" aria-label={t('Your account', 'आपका खाता')} className="grid size-11 shrink-0 cursor-pointer place-items-center bg-accent text-sm font-semibold text-white uppercase">
            {initialsOf(user?.name)}
          </button>
          <div ref={account} id="account" popover="auto" onClick={() => account.current?.hidePopover()} className="absolute inset-auto top-16 right-4 m-0 w-60 border border-ink bg-white py-2 text-ink sm:right-6 lg:top-18 lg:right-8">
            <p className="border-b border-ink/12 px-4 pt-1 pb-3 text-sm">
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
        </header>

        <main className="px-4 pt-3 pb-10 sm:px-6 lg:px-8">
          <div className="space-y-4">{children}</div>
        </main>
      </div>
    </div>
  )
}
