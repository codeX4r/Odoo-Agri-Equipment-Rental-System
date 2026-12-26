import { motion } from 'motion/react'
import { popIn } from '../motion'

export function SubmitButton({ children, disabled }: { children: string; disabled?: boolean }) {
  return (
    <motion.button
      variants={popIn}
      type="submit"
      disabled={disabled}
      className="min-h-12 w-full cursor-pointer rounded-full disabled:cursor-wait disabled:opacity-60 border border-ink bg-orange px-8 font-semibold shadow-hard"
      whileTap={{ x: 2, y: 3, boxShadow: '0 0 0 #2a2410' }}
    >
      {children}
    </motion.button>
  )
}
