import { Lightbulb } from 'lucide-react'
import type { ReactNode } from 'react'

/** One piece of advice below the weather, with an optional next step. */
export function Suggestion({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="mx-2 mb-2 rounded-lg border border-leaf/35 bg-leaf/10 px-2.5 py-2 text-xs leading-snug wrap-anywhere">
      <p className="mb-0.5 flex items-center gap-1.5 font-semibold">
        <Lightbulb aria-hidden className="size-4 shrink-0 text-leaf" />
        {title}
      </p>
      <p>{text}</p>
      {children}
    </div>
  )
}
