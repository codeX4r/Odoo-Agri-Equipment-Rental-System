import { motion } from 'motion/react'
import type { ComponentType } from 'react'
import { popIn } from '../motion'

type Props = { art: ComponentType; /** Width and background, and a tilt when it sits on a card's edge. */ className: string }

/** A small framed drawing that keeps moving. The browser pauses it while it is off screen. */
export function MovingPicture({ art: Drawing, className }: Props) {
  return (
    <motion.span
      aria-hidden
      variants={popIn}
      className={`block aspect-[9/7] shrink-0 overflow-hidden rounded-lg border border-ink pt-1 [content-visibility:auto] ${className}`}
    >
      <Drawing />
    </motion.span>
  )
}
