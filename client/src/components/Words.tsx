import { motion } from 'motion/react'
import { Fragment } from 'react'
import { blurIn, bodyStagger, inView, popIn, stagger, wordStagger } from '../motion'
import { Art } from './Art'

type Piece = string | { art: string }

/** Reveals each word in turn. Splits on words because splitting letters breaks Devanagari. */
function Line({ pieces }: { pieces: Piece[] }) {
  return (
    <span className="block">
      {pieces.map((piece, index) =>
        typeof piece === 'string' ? (
          piece.split(' ').map((word, wordIndex) => (
            <Fragment key={`${index}-${wordIndex}`}>
              <motion.span variants={blurIn} className="blur-in inline-block">
                {word}
              </motion.span>{' '}
            </Fragment>
          ))
        ) : (
          <Fragment key={index}>
            <motion.span variants={popIn} className="inline-block h-[0.95em] w-[1.1em] align-[-0.16em]">
              <Art name={piece.art} />
            </motion.span>{' '}
          </Fragment>
        ),
      )}
    </span>
  )
}

export function HeroTitle({ lines, delay }: { lines: Piece[][]; delay: number }) {
  return (
    <motion.h1 className="display" variants={stagger(wordStagger, delay)} initial="hidden" animate="shown">
      {lines.map((pieces, index) => (
        <Line key={index} pieces={pieces} />
      ))}
    </motion.h1>
  )
}

type HeadingProps = { lines: string[]; className?: string; as?: 'h1' | 'h2' }

export function Heading({ lines, className = '', as = 'h2' }: HeadingProps) {
  const Tag = motion[as]

  return (
    <Tag
      key={lines.join(' ')}
      className={`heading ${className}`}
      variants={stagger(wordStagger)}
      initial="hidden"
      whileInView="shown"
      viewport={inView}
    >
      {lines.map((line) => (
        <Line key={line} pieces={[line]} />
      ))}
    </Tag>
  )
}

/** Supporting text under a heading. It follows the heading with the same word-by-word reveal. */
export function BodyText({ children, className = '', delay = 0.25 }: { children: string; className?: string; delay?: number }) {
  return (
    <motion.p
      key={children}
      className={`leading-relaxed text-muted ${className}`}
      variants={stagger(bodyStagger, delay)}
      initial="hidden"
      whileInView="shown"
      viewport={inView}
    >
      <Line pieces={[children]} />
    </motion.p>
  )
}
