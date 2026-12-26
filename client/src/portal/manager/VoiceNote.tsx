import { useEffect, useState, type ChangeEvent } from 'react'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import type { Request } from './office'

const LARGEST = 5 * 1024 * 1024
const toBase64 = (file: File) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => failed(reader.error)
    reader.readAsDataURL(file)
  })

/** What the farmer said, to listen to again. In WhatsApp, share the voice note to Files and choose it here. */
export function VoiceNote({ request, onSaved }: { request: Request; onSaved: () => void }) {
  const { t } = useStaff()
  const { send, busy, failure } = useSend()
  const [sound, setSound] = useState<string | null>(null)
  const [wrong, setWrong] = useState(false)

  useEffect(() => {
    if (!request.has_voice) return
    let address = ''
    let current = true
    // Loaded whole, because Safari cannot jump inside a sound that needs a session.
    fetch(`/api/v1/requests/${request.id}/voice`)
      .then((answer) => (answer.ok ? answer.blob() : Promise.reject(new Error())))
      .then((blob) => {
        if (!current) return
        address = URL.createObjectURL(blob)
        setSound(address)
      })
      .catch(() => current && setWrong(true))
    return () => {
      current = false
      if (address) URL.revokeObjectURL(address)
    }
  }, [request.id, request.has_voice])

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setWrong(file.size > LARGEST)
    if (file.size <= LARGEST && (await send(`/requests/${request.id}/voice`, { content_base64: await toBase64(file) }))) onSaved()
  }

  return (
    <div className="my-3 text-sm">
      {sound && <audio controls src={sound} className="w-full" aria-label={t('Voice note', 'आवाज़ का संदेश')} />}
      {!request.has_voice && request.channel === 'whatsapp' && (
        <label className="block font-semibold">
          {busy ? t('Please wait…', 'कृपया रुकें…') : t('Add the voice note', 'आवाज़ का संदेश जोड़ें')}
          <input type="file" accept="audio/*,.ogg,.opus,.m4a,.amr" disabled={busy} onChange={choose} className="mt-2 block min-h-11 w-full text-sm font-normal" />
        </label>
      )}
      {wrong && (
        <p role="alert" className="font-semibold text-error">
          {request.has_voice ? t('The voice note could not be loaded.', 'आवाज़ का संदेश नहीं खुला।') : t('Choose a voice note of up to 5 MB.', '5 MB तक का संदेश चुनें।')}
        </p>
      )}
      <Problem error={failure} />
    </div>
  )
}
