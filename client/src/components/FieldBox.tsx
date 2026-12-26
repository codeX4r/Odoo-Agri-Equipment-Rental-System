const spokes = 'M0-6V6M-6 0H6'

/** A frame marked out by a small tractor, as if it were a field. It fills its positioned parent; index.css moves it. */
export function FieldBox() {
  return (
    <span aria-hidden className="field-box">
      <i />
      <i />
      <i />
      <i />
      <svg viewBox="0 0 64 46" className="field-tractor" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle className="field-smoke" cx="47" cy="6" r="3.5" fill="var(--color-muted)" stroke="none" />
        <g className="field-engine">
          <path d="M12 24 15 6h15l4 18" fill="var(--color-cream)" />
          <path d="M9 5h25" strokeWidth="4" />
          <path d="M47 20V11" strokeWidth="3" />
          <path d="M8 34V23h24l3-3h20c3 0 5 2 5 5v9z" fill="var(--color-amber)" />
          <path d="M44 26h9" />
        </g>
        <g transform="translate(17 32)">
          <g className="field-wheel">
            <circle r="12" fill="var(--color-ink)" />
            <circle r="6" fill="var(--color-amber)" />
            <path d={spokes} strokeWidth="1.5" />
          </g>
        </g>
        <g transform="translate(51 37)">
          <g className="field-wheel">
            <circle r="7.5" fill="var(--color-ink)" />
            <circle r="3" fill="var(--color-amber)" />
            <path d={spokes} strokeWidth="1.5" transform="scale(.5)" />
          </g>
        </g>
      </svg>
    </span>
  )
}
