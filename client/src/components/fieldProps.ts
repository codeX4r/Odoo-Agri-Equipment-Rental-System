const inputStyle =
  'mt-1.5 min-h-12 w-full rounded-lg border border-ink/60 bg-white px-3 text-base transition-colors hover:border-ink aria-invalid:border-2 aria-invalid:border-error'

/** Links an input to its message. Use with an input that has the same `id`. */
export const fieldProps = (id: string, error?: string) => ({
  id,
  name: id,
  className: inputStyle,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error ? `${id}-error` : undefined,
})
