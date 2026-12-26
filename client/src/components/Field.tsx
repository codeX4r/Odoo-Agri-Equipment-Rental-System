import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { detailIn } from '../motion'

type Props = { id: string; label: string; error?: string; hint?: string; children: ReactNode }

export function Field({ id, label, error, hint, children }: Props) {
  return (
    <motion.div variants={detailIn}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && (
        <motion.p
          id={`${id}-error`}
          className="mt-1.5 text-sm font-semibold text-error"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
        >
          {error}
        </motion.p>
      )}
    </motion.div>
  )
}
