import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import { cardIn, cardStagger } from '../motion'

type Props = { children: ReactNode; className?: string; index?: number; as?: 'div' | 'li' | 'section' }

/**
 * A card that rises when it reaches the screen, then reveals its parts in order.
 * Give each part a variant such as `detailIn`. Cards in a row follow each other by `index`.
 */
export function Card({ children, className = '', index = 0, as = 'div' }: Props) {
  const [inRow] = useState(() => window.matchMedia('(min-width: 64rem)').matches)
  const Tag = motion[as]

  return (
    <Tag
      className={`card ${className}`}
      variants={cardIn}
      custom={inRow ? index * cardStagger : 0}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.25 }}
    >
      {children}
    </Tag>
  )
}
