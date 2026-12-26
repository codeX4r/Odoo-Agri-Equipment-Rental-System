type CsvColumn<Row> = { label: string; value: (row: Row) => string | number }

export function toCsv<Row>(columns: CsvColumn<Row>[], rows: Row[]) {
  const quote = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`
  const lines = [columns.map((column) => column.label), ...rows.map((row) => columns.map((column) => column.value(row)))]
  return lines.map((line) => line.map(quote).join(',')).join('\r\n')
}

export function downloadCsv<Row>(name: string, columns: CsvColumn<Row>[], rows: Row[]) {
  // The mark at the start makes Excel read Hindi correctly.
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(columns, rows)], { type: 'text/csv' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.csv` })
  link.click()
  URL.revokeObjectURL(url)
}
