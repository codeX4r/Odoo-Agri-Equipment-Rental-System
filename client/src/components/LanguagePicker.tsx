import { Globe } from 'lucide-react'
import { useState } from 'react'
import { languageCodes, languages, type Language } from '../languages'

type Props = { language: Language; onChoose: (language: Language) => Promise<void> }

/** Every language under its own name, with the English name beside it. */
export function LanguagePicker({ language, onChoose }: Props) {
  const [state, setState] = useState<'ready' | 'loading' | 'failed'>('ready')

  async function choose(next: Language) {
    setState('loading')
    try {
      await onChoose(next)
      setState('ready')
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="relative shrink-0">
      <Globe aria-hidden className="pointer-events-none absolute top-3.5 start-3.5 z-1 size-4" strokeWidth={1.8} />
      <select
        aria-label={language === 'en' ? 'Language' : 'भाषा / Language'}
        aria-busy={state === 'loading'}
        value={language}
        disabled={state === 'loading'}
        onChange={(event) => choose(event.target.value as Language)}
        className="languages overflow-hidden whitespace-nowrap min-h-11 max-w-30 rounded-full border border-ink/60 bg-white pe-3 ps-9 text-sm font-semibold transition-colors hover:border-ink sm:max-w-44"
      >
        {languageCodes.map((code) => (
          <option key={code} value={code} lang={code} data-english={code === 'en' ? undefined : languages[code].english}>
            {languages[code].name}
          </option>
        ))}
      </select>
      {state === 'failed' && (
        <p role="alert" className="absolute top-full end-0 z-30 mt-1 w-max max-w-60 rounded-lg border border-error bg-white px-3 py-2 text-xs font-semibold text-error">
          {language === 'hi' ? 'भाषा नहीं खुली। इंटरनेट देखें।' : 'Not loaded. Check your internet.'}
        </p>
      )}
    </div>
  )
}
