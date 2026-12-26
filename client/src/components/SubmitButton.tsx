import { motion } from 'motion/react'
import { popIn } from '../motion'

export function SubmitButton({ children }: { children: string }) {
  return (
    <motion.button
      variants={popIn}
      type="submit"
      className="min-h-12 w-full cursor-pointer rounded-full border border-ink bg-orange px-8 font-semibold shadow-hard"
      whileTap={{ x: 2, y: 3, boxShadow: '0 0 0 #2a2410' }}
    >
      {children}
    </motion.button>
  )
}
