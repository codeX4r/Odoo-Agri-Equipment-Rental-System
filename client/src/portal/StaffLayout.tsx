import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { SignOutButton } from '../components/SignOutButton'
import { useSession } from '../session'
import type { Role } from '../signInForm'
import { useDocumentLanguage } from '../useDocumentLanguage'
import { useLoad } from './live'
import { FarmerSearch } from './FarmerSearch'
import { menus } from './menus'
import { useStaff } from './staff'

const linkStyle = 'inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold underline underline-offset-4'

type SeasonalNeed = { season: 'Rabi' | 'Kharif'; task: 'sow' | 'grow' | 'harvest' }

function ReadinessAlert({ close }: { close: () => void }) {
  const { t } = useStaff()
  const { data, reload } = useLoad<{ items: SeasonalNeed[] }>('/alerts/readiness')
  useEffect(() => {
    const timer = setInterval(reload, 60 * 60 * 1000)
    return () => clearInterval(timer)
  }, [reload])
  if (!data?.items.length) return null

  const needs = {
    sow: t('Sowing · Tractor, rotavator and seed drill', 'बुवाई · ट्रैक्टर, रोटावेटर और सीड ड्रिल'),
    grow: t('Irrigation · Water pump', 'सिंचाई · पानी का पंप'),
    harvest: t('Harvest · Harvester', 'कटाई · हार्वेस्टर'),
  }
  return (
    <aside aria-label={t('Seasonal demand', 'मौसमी ज़रूरत')} className="mt-3 max-h-[45dvh] shrink-0 space-y-2 overflow-y-auto rounded-lg border border-ink/25 bg-cream p-3 text-sm leading-snug">
      <h2 className="font-semibold">{t('Farmers may need', 'किसानों को ज़रूरत पड़ सकती है')}</h2>
      {data.items.map(({ season, task }) => (
        <p key={season}>
          <strong className="text-accent">{t(season, season === 'Rabi' ? 'रबी' : 'खरीफ')}</strong>
          {' · '}{needs[task]}
        </p>
      ))}
      <p className="text-xs text-ink/80">{t('Check availability and schedule any service due before fieldwork.', 'उपलब्धता जाँचें और खेत के काम से पहले ज़रूरी सर्विस कराएँ।')}</p>
      <Link to="/portal/manager/workshop" onClick={close} className="block rounded-md bg-sky px-2 py-2 text-center text-xs font-semibold hover:underline">
        {t('Check workshop', 'वर्कशॉप देखें')}
      </Link>
    </aside>
  )
}

export function StaffLayout({ role, children, footer }: { role: Role; children: ReactNode; footer?: (close: () => void) => ReactNode }) {
  const { language, setLanguage, t, label } = useStaff()
  const { user } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  useDocumentLanguage(language)

  const closeMenu = () => setMenuOpen(false)
  const home = `/portal/${role}`
  const manager = role === 'manager'
  const isOffice = role === 'manager' || role === 'owner'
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
        <div className={manager || footer ? 'lg:sticky lg:top-3 lg:flex lg:h-[calc(100dvh-5.625rem)] lg:min-h-80 lg:flex-col lg:overflow-y-auto' : 'contents'}>
          <ul className={`grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1 ${manager ? 'lg:min-h-0 lg:flex-1 lg:auto-rows-min lg:overflow-y-auto' : footer ? '' : 'lg:sticky lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:overflow-y-auto'}`}>
            {menus[role].map(({ path, name }) => (
              <li key={path}>
                <NavLink
                  end={path === ''}
                  to={path ? `${home}/${path}` : home}
                  onClick={closeMenu}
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
          {manager ? <ReadinessAlert close={closeMenu} /> : footer?.(closeMenu)}
        </div>
      </nav>

      <main className="min-w-0 px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-7xl space-y-4">{children}</div>
      </main>
    </div>
  )
}
