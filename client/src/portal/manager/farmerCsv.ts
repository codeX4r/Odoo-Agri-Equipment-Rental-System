/** Reads a spreadsheet saved as CSV. Commas, quotes and line breaks inside quotes are kept. */
export function parseCsv(text: string) {
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const source = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  for (let index = 0; index < source.length; index++) {
    const letter = source[index]
    if (quoted) {
      if (letter !== '"') cell += letter
      else if (source[index + 1] === '"') cell += source[++index]
      else quoted = false
    } else if (letter === '"') quoted = true
    else if (letter === ',' || letter === '\n') {
      rows.at(-1)!.push(cell.trim())
      cell = ''
      if (letter === '\n') rows.push([])
    } else cell += letter
  }
  rows.at(-1)!.push(cell.trim())
  return rows.filter((row) => row.some(Boolean))
}

export const importColumns = ['name', 'phone', 'village', 'district', 'field_name', 'crop', 'size', 'unit', 'old_due', 'due_since'] as const
const required = ['name', 'phone', 'village', 'district']

/** Rows as the server wants them, or the headings that are missing. Extra columns are ignored. */
export function readFarmers(text: string): { rows: Record<string, string>[]; missing: string[] } {
  const [head = [], ...body] = parseCsv(text)
  const names = head.map((name) => name.toLowerCase().replace(/\s+/g, '_'))
  const missing = required.filter((name) => !names.includes(name))
  const rows = body.map((cells) => Object.fromEntries(importColumns.flatMap((name) => (names.includes(name) ? [[name, cells[names.indexOf(name)] ?? '']] : []))))
  return { rows: missing.length ? [] : rows.map((row) => (row.unit ? { ...row, unit: row.unit.toLowerCase() } : row)), missing }
}
