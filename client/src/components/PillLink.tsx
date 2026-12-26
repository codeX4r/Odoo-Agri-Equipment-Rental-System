import { Link } from 'react-router'

type Props = { href: string; children: string; style?: 'solid' | 'dashed' }

const styles = {
  solid: 'border-solid bg-orange',
  dashed: 'border-dashed bg-cream',
}

export function PillLink({ href, children, style = 'solid' }: Props) {
  return (
    <Link
      to={href}
      className={`group inline-flex min-h-11 items-center gap-2 rounded-full border border-ink px-5 text-sm font-semibold whitespace-nowrap shadow-hard transition duration-150 active:translate-x-0.5 active:translate-y-[3px] active:shadow-none ${styles[style]}`}
    >
      {children}
      <span aria-hidden className="transition-transform duration-150 group-hover:translate-x-1">
        →
      </span>
    </Link>
  )
}
