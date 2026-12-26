import { motion } from 'motion/react'
import { Fragment } from 'react'
import { blurIn, bodyStagger, inView, popIn, stagger, wordStagger } from '../motion'
import { Art } from './Art'
import { FieldBox } from './FieldBox'

type Piece = string | { art: string } | { boxed: string }

/** Splits on words because splitting letters breaks Devanagari. */
function Words({ text }: { text: string }) {
  return text.split(' ').map((word, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <motion.span variants={blurIn} className="blur-in inline-block">
        {word}
      </motion.span>
    </Fragment>
  ))
}

/** Reveals each word in turn. */
function Line({ pieces }: { pieces: Piece[] }) {
  return (
    <span className="block">
      {pieces.map((piece, index) =>
        typeof piece === 'string' ? (
          <Fragment key={index}>
            <Words text={piece} />{' '}
          </Fragment>
        ) : 'boxed' in piece ? (
          <Fragment key={index}>
            <span className="boxed">
              <Words text={piece.boxed} />
              <FieldBox />
            </span>{' '}
          </Fragment>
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

type HeadingProps = {
  lines: string[]
  /** The start of a line that a small tractor draws a box around. */
  boxed?: string
  className?: string
  as?: 'h1' | 'h2'
}

const withBox = (line: string, boxed?: string): Piece[] => (boxed && line.startsWith(boxed) ? [{ boxed }, line.slice(boxed.length).trim()] : [line])

export function Heading({ lines, boxed, className = '', as = 'h2' }: HeadingProps) {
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
        <Line key={line} pieces={withBox(line, boxed)} />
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
