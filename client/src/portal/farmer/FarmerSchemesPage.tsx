import { ArrowUpRight, MapPin, UserRound, X } from 'lucide-react'
import { useRef } from 'react'
import { Navigate } from 'react-router'
import { isCode, useDates, useLoad } from '../live'
import { Waiting } from '../liveUi'
import { useStaff } from '../staff'
import { Button, Note, PageHead, Panel, Status } from '../ui'
import { SchemePicture } from './schemeArt'
import { schemeNames } from './schemeNames'

type Details = { title: string; updated_on: string; sections: { title: string; lines: string[] }[] }
type Scheme = { key: string; level: 'central' | 'state'; site: string; page: string | null; details: Details | null }
type Schemes = { state: string; checked_on: string; items: Scheme[] }

const linkStyle = 'inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent'

/** The words of the government portal, over the page. Escape, the button and a tap outside close it. */
function FullDetails({ name, page, details }: { name: string; page: string; details: Details }) {
  const { t, language } = useStaff()
  const { day } = useDates()
  const box = useRef<HTMLDialogElement>(null)

  return (
    <>
      <Button look="plain" onClick={() => box.current?.showModal()}>
        {t('Full details', 'पूरी जानकारी')}
      </Button>
      <dialog
        ref={box}
        aria-label={name}
        onClick={(event) => event.target === box.current && box.current.close()}
        className="card m-auto max-h-[85dvh] w-[min(42rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain bg-cream p-0 text-ink backdrop:bg-ink/50"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-xl font-semibold">{name}</h2>
            <button type="button" aria-label={t('Close', 'बंद करें')} onClick={() => box.current?.close()} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-ink/30 bg-white hover:border-ink">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">
            {t('From Vikaspedia, updated on', 'विकासपीडिया से, अपडेट की तारीख:')} {day(details.updated_on)}
            {language !== 'en' && ` · ${t('In English', 'अंग्रेज़ी में')}`}
          </p>
          <div lang="en" dir="ltr" className="mt-4 space-y-5 text-sm break-words">
            {details.sections.map(({ title, lines }, at) => (
              <section key={at}>
                <h3 className="text-base font-semibold">{title}</h3>
                <ul className="mt-2 list-disc space-y-1.5 ps-5 marker:text-orange">
                  {lines.map((line, row) => (
                    <li key={row}>{line}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <a href={page} target="_blank" rel="noreferrer" className={`mt-3 ${linkStyle}`}>
            {t('Read on Vikaspedia', 'विकासपीडिया पर पढ़ें')}
            <ArrowUpRight aria-hidden className="size-4" />
          </a>
        </div>
      </dialog>
    </>
  )
}

function SchemeCard({ scheme: { key, site, page, details }, index }: { scheme: Scheme; index: number }) {
  const { t } = useStaff()
  const words = schemeNames[key]
  if (!words) return null // the server knows a newer scheme than this page

  const facts = [
    { Icon: UserRound, name: t('Who can get it', 'किसे मिलेगा'), text: t(...words.who) },
    { Icon: MapPin, name: t('How to apply', 'आवेदन कैसे करें'), text: t(...words.apply) },
  ]
  return (
    <Panel index={index} className="flex flex-col overflow-hidden bg-white/55">
      <SchemePicture scheme={key} />
      <div className="flex grow flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg leading-snug font-semibold">{t(...words.name)}</h3>
          <Status value="Active" />
        </div>
        <p className="mt-3 rounded-lg bg-amber/35 px-3 py-2.5 font-semibold">{t(...words.gives)}</p>
        <dl className="mt-4 space-y-3 text-sm">
          {facts.map(({ Icon, name, text }) => (
            <div key={name} className="grid grid-cols-[1.25rem_1fr] gap-x-2.5">
              <Icon aria-hidden className="mt-0.5 size-4.5 text-leaf" />
              <div>
                <dt className="text-muted">{name}</dt>
                <dd className="font-medium">{text}</dd>
              </div>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-2 pt-5">
          {details && page && details.sections.length > 0 && <FullDetails name={t(...words.name)} page={page} details={details} />}
          <a href={site} target="_blank" rel="noreferrer" className={linkStyle}>
            {t('Official website', 'सरकारी वेबसाइट')}
            <ArrowUpRight aria-hidden className="size-4" />
          </a>
        </div>
      </div>
    </Panel>
  )
}

/** Open government schemes: central ones, and those of the farmer's own state. */
export function FarmerSchemesPage() {
  const { t, label } = useStaff()
  const { day } = useDates()
  const { data, error, reload } = useLoad<Schemes>('/me/schemes')
  if (isCode(error, 'PROFILE_MISSING')) return <Navigate to="/portal/farmer/profile" replace /> // the schemes depend on the state
  if (!data) return <Waiting error={error} reload={reload} />

  const groups = [
    { level: 'state', title: `${t('Schemes of your state', 'आपके राज्य की योजनाएँ')}: ${label(data.state)}` },
    { level: 'central', title: t('Central government schemes', 'केंद्र सरकार की योजनाएँ') },
  ]
  return (
    <>
      <PageHead title={t('Government schemes', 'सरकारी योजनाएँ')} body={t('Active schemes for farmers from your state and the central government', 'किसानों के लिए राज्य और केंद्र सरकार की चालू योजनाएँ')} />
      {groups.map(({ level, title }) => {
        const items = data.items.filter((scheme) => scheme.level === level)
        return (
          <section key={level} className="space-y-4">
            <h2 className="text-xl font-semibold">{title}</h2>
            {items.length === 0 && <Note>{t('We have not checked any scheme here yet. Please ask your agriculture office.', 'यहाँ की कोई योजना अभी जाँची नहीं गई है। कृपया अपने कृषि कार्यालय से पूछें।')}</Note>}
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
              {items.map((scheme, index) => (
                <SchemeCard key={scheme.key} scheme={scheme} index={index} />
              ))}
            </div>
          </section>
        )
      })}
      <p className="text-sm text-muted">
        {t('Last checked on', 'पिछली जाँच:')} {day(data.checked_on)}. {t('Rules can change. Dharti Agri Rentals does not run these schemes and takes no fee for them.', 'नियम बदल सकते हैं। ये योजनाएँ धरती एग्री रेंटल्स नहीं चलाती और इनके लिए कोई फ़ीस नहीं लेती।')}
      </p>
    </>
  )
}
