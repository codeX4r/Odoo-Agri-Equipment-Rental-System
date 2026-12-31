import { useEffect, useState, type FormEvent } from 'react'
import { CloudCheck, CloudOff, RefreshCw, TriangleAlert, ChevronDown } from 'lucide-react'
import { useStaff } from '../portal/staff'
import { Button } from '../portal/ui'
import { smallJpeg } from '../portal/operator/work'
import type { Entry, FieldDB } from './database'
import type { FieldState } from './useField'

export function LocalPhoto({ db, photoKey }: { db: FieldDB; photoKey?: string }) {
  const { t } = useStaff()
  const [url, setUrl] = useState('')
  useEffect(() => {
    let active = true
    let src = ''
    if (photoKey) void db.photos.get(photoKey).then(photo => {
      if (active && photo) {
        src = URL.createObjectURL(photo.blob)
        setUrl(src)
      }
    }).catch(() => {})
    return () => { active = false; URL.revokeObjectURL(src) }
  }, [db, photoKey])
  return url ? <img className="max-h-56 rounded-lg" src={url} alt={t('Photo upload pending', 'फ़ोटो भेजना बाकी है')} /> : null
}

function values(snapshot?: string) {
  if (!snapshot) return []
  try {
    const result = JSON.parse(snapshot)
    return Array.isArray(result) ? result : []
  } catch { return [] }
}

function Review({ entry, state }: { entry: Entry; state: FieldState }) {
  const { t } = useStaff()
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  const labels: Record<string, string> = {
    meter_start: t('Start reading', 'शुरू की रीडिंग'), meter_end: t('End reading', 'अंत की रीडिंग'),
    actual_acres: t('Acres done', 'कितने एकड़ हुए'), idle_hours: t('Hours lost', 'खोए घंटे'), idle_reason: t('Why was time lost?', 'समय क्यों खोया?'),
    litres: t('Litres', 'लीटर'), cost: t('Cost', 'खर्च'), note: t('Note', 'नोट'), reason: t('Reason', 'कारण'),
    phone: t('Mobile number', 'मोबाइल नंबर'), location: t('Location', 'जगह'), issue: t('Problem', 'समस्या'), hours: t('Hours', 'घंटे'),
  }
  const names = {
    jobs: t('Start work', 'काम शुरू करें'), finish: t('Finish work', 'काम पूरा करें'), pause: t('Pause', 'रोकें'),
    resume: t('Resume work', 'काम फिर शुरू करें'), photos: t('Field photo', 'खेत की फ़ोटो'), fuel: t('Diesel', 'डीज़ल'),
    stop: t('Stop work', 'काम बंद करें'), breakdowns: t('Breakdown', 'ख़राबी'),
  }
  const editable = entry.state === 'invalid'
  const confirm = ['METER_JUMP','TOO_MANY_ACRES'].includes(entry.code ?? '')
  async function correct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const file = data.get('photo')
    data.delete('photo')
    if (!data.get('idle_reason')) data.delete('idle_reason')
    setSaving(true)
    try {
      const photo = file instanceof File ? await smallJpeg(file) : undefined
      await state.db.correct(entry, { ...Object.fromEntries(data) as Record<string, string>, ...(confirm && { checked: true }) }, photo)
      state.wake()
    } catch {
      setError(true)
    } finally { setSaving(false) }
  }
  const fields = Object.entries(entry.body ?? {}).filter(([name]) => Object.hasOwn(labels, name))
  const conflict = entry.state === 'conflict'
  const original = values(entry.original)
  const current = values(entry.current)
  const changes = [t('Booking','बुकिंग'), t('Start','शुरू'), t('End','अंत'), t('Machines and operator','मशीनें और ऑपरेटर'),
    t('Field','खेत'), t('Acres','एकड़'), t('Status','स्थिति'), t('Job','काम'), t('Version','संस्करण'), t('Meter','मीटर')]
  return (
    <li className="space-y-2 border-t border-ink/20 py-3 wrap-anywhere">
      <strong>#{entry.booking} · {names[entry.action] ?? t('Record needs review', 'रिकॉर्ड जाँचें')}</strong>
      <p>{new Date(entry.created).toLocaleString()} · {t('Attempts', 'कोशिशें')} {entry.attempts}</p>
      <p>{entry.after ? t('Waiting for earlier work', 'पहले का काम भेजना बाकी है') :
        entry.state === 'sending' ? t('Synchronizing', 'भेज रहे हैं') :
        entry.error || (entry.action === 'photos' ? t('Photo upload pending', 'फ़ोटो भेजना बाकी है') : t('Waiting for connection', 'कनेक्शन का इंतज़ार है'))}</p>
      {entry.code === 'METER_TOO_LOW' && <p>{t('Check the meter against the previous reading.', 'मीटर की पिछली रीडिंग जाँचें।')}</p>}
      {entry.code === 'STALE_VERSION' && <p>{t('Work changed on another device. Check with the manager.', 'दूसरे डिवाइस पर काम बदला है। मैनेजर से जाँचें।')}</p>}
      {entry.code === 'NOT_FOUND' && <p>{t('This booking is missing or no longer assigned to you.', 'बुकिंग नहीं मिली या अब आपको नहीं दी गई है।')}</p>}
      {entry.code === 'WORK_CHANGED' && <p>{t('The schedule, machine, meter or work changed.', 'समय, मशीन, मीटर या काम बदल गया है।')}</p>}
      {entry.code === 'MACHINE_UNAVAILABLE' && <p>{t('Machine unavailable. Call the manager.', 'मशीन उपलब्ध नहीं है। मैनेजर को फ़ोन करें।')}</p>}
      {entry.action === 'photos' && <LocalPhoto db={state.db} photoKey={entry.key} />}
      {conflict && <>
        <p>{t('Check with the manager. This record is only on your device. Original → server', 'मैनेजर से जाँच कराएँ। रिकॉर्ड सिर्फ़ आपके डिवाइस पर है। पहले → सर्वर')}</p>
        {changes.map((name,i) => <p key={name} className={current.length && String(original[i]) !== String(current[i]) ? 'font-bold' : ''}>{name} · {String(original[i] ?? '—')} → {String(current[i] ?? '—')}</p>)}
      </>}
      <form className="space-y-2" onSubmit={correct}>
        {fields.map(([name,value]) => editable ?
          <label key={name} className="block">{labels[name]}
            <input className="block min-h-11 w-full rounded-lg border bg-white px-3" name={name} defaultValue={String(value)} required />
          </label> : <p key={name}>{labels[name]} · {String(value)}</p>)}
        {editable && entry.action === 'finish' && !entry.body?.idle_reason && <label className="block">
          {t('Why was time lost?', 'समय क्यों खोया?')}
          <input className="block min-h-11 w-full rounded-lg border bg-white px-3" name="idle_reason" />
        </label>}
        {editable && entry.action === 'photos' && <label>{t('Choose another photo','दूसरी फ़ोटो चुनें')}
          <input required type="file" name="photo" accept="image/*" className="block min-h-11 w-full" /></label>}
        {editable && <Button disabled={saving}>{confirm ? t('I checked these values. Send again.', 'मैंने जाँच लिया। फिर भेजें।') : t('Save correction','सुधार सहेजें')}</Button>}
        {error && <p role="alert">{t('Correction not saved. Check the photo and device storage.', 'सुधार नहीं सहेजा। फ़ोटो और डिवाइस की जगह जाँचें।')}</p>}
      </form>
    </li>
  )
}

export function SyncStatus({ state }: { state: FieldState }) {
  const { t } = useStaff()
  const [open, setOpen] = useState(false)
  const { connection, rows, progress, last } = state
  const conflict = rows.some(e => e.state === 'conflict')
  const failed = rows.some(e => ['failed','invalid'].includes(e.state))
  const storage = connection === 'storage' || connection === 'full'
  const ready = connection === 'online' && !rows.length
  const title = connection === 'full' ? t('Storage full','जगह भर गई') :
    storage ? t('Device storage unavailable','डिवाइस पर सहेज नहीं सकते') :
    connection === 'login' ? t('Sign in again','फिर साइन इन करें') :
    progress ? t(`Synchronizing · ${progress[0]} of ${progress[1]} uploaded`, `भेज रहे हैं · ${progress[1]} में से ${progress[0]} भेजे`) :
    conflict ? t('Conflict detected · review required','जानकारी बदली है · जाँचें') :
    failed ? t('Synchronization failed','भेज नहीं सके') :
    connection === 'offline' ? t('Offline','ऑफ़लाइन') :
    connection === 'down' ? t('Server unavailable','सर्वर उपलब्ध नहीं है') :
    ready ? t('Online · all work synchronized','ऑनलाइन · सारा काम भेजा गया') :
    t('Waiting for connection','कनेक्शन का इंतज़ार है')
  const color = storage || (failed && !conflict) ? 'bg-red-100 text-red-950' : conflict ? 'bg-yellow-100 text-yellow-950' :
    progress ? 'bg-blue-100 text-blue-950' : ready ? 'bg-green-100 text-green-950' : 'bg-orange-100 text-orange-950'
  const Icon = failed || conflict || storage ? TriangleAlert : progress ? RefreshCw : ready ? CloudCheck : CloudOff
  return (
    <section className="mb-4 rounded-xl border border-ink/20 bg-white text-sm print:hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-start font-semibold ${color}`}>
        <Icon size={20} aria-hidden className="shrink-0" />
        <span aria-live="polite" className="grow">{title}
          {rows.length > 0 && <span className="block text-xs">{t(`Saved on this device · ${rows.length} pending`, `इस डिवाइस पर सहेजा · ${rows.length} बाकी`)}</span>}
        </span>
        <ChevronDown aria-hidden className={open ? 'rotate-180' : ''} />
      </button>
      {state.low && <p className="p-3" role="alert">{t('Low storage or offline reload unavailable. Keep this page open.', 'जगह कम है या पेज ऑफ़लाइन नहीं खुलेगा। इसे खुला रखें।')}</p>}
      {open && <div className="space-y-3 p-4">
        {last > 0 && <p>{t('Last successful upload','आख़िरी बार भेजा')} · {new Date(last).toLocaleString()}</p>}
        <p>{t('Keep this device safe. Clearing site data removes unsent work. Reopen this page with a connection to sync.', 'डिवाइस सुरक्षित रखें। साइट का डेटा मिटाने से बाकी काम खो जाएगा। इंटरनेट आने पर पेज फिर खोलें।')}</p>
        <Button disabled={!!progress} onClick={() => state.wake(true)}>{t('Retry now','अभी फिर कोशिश करें')}</Button>
        <ul>{rows.map(entry => <Review key={entry.key} entry={entry} state={state} />)}</ul>
      </div>}
    </section>
  )
}
