import { useState } from 'react'
import { useSend } from '../live'
import { Problem } from '../liveUi'
import { managerPath, plural, useStaff } from '../staff'
import { Button, DataTable, Facts, Note, PageHead, Panel, PanelTitle, TextLink } from '../ui'
import { importColumns, readFarmers } from './farmerCsv'

type Result = { farmers: number; known: number; fields: number; dues: number; problems: { row: number; message: string }[] }
const PER_REQUEST = 100
const example = `${importColumns.join(',')}\nDemo Farmer,9000000199,Sanwer,Indore,Near the well,Soybean,4.8,bigha,2500,2026-04-10\n`

/** Brings the paper lists in from a spreadsheet: farmers, their fields and old dues. */
export function ImportPage() {
  const { t } = useStaff()
  const { send, failure } = useSend()
  const [file, setFile] = useState<{ name: string; rows: Record<string, string>[]; missing: string[] } | null>(null)
  const [done, setDone] = useState(0)
  const [working, setWorking] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  async function choose(chosen?: File) {
    setResult(null)
    setDone(0)
    setFile(chosen ? { name: chosen.name, ...readFarmers(await chosen.text()) } : null)
  }

  /** In parts, because a list of 1,200 is too large for one request. Farmers already saved are skipped, so it is safe to run again. */
  async function save() {
    setWorking(true)
    const total: Result = { farmers: 0, known: 0, fields: 0, dues: 0, problems: [] }
    for (let start = 0; start < file!.rows.length; start += PER_REQUEST) {
      const part = await send<Result>('/farmers/import', { rows: file!.rows.slice(start, start + PER_REQUEST) })
      if (!part) break
      for (const key of ['farmers', 'known', 'fields', 'dues'] as const) total[key] += part[key]
      // Row 1 of the file holds the headings.
      total.problems.push(...part.problems.map((problem) => ({ ...problem, row: problem.row + start + 1 })))
      setDone(Math.min(file!.rows.length, start + PER_REQUEST))
      setResult({ ...total })
    }
    setWorking(false)
  }

  return (
    <>
      <TextLink to={managerPath('farmers')}>{t('All farmers', 'सभी किसान')}</TextLink>
      <PageHead title={t('Import farmers', 'किसानों की सूची लाएँ')} body={t('Farmers, their fields and what they still owe from the old khata', 'किसान, उनके खेत और पुराने खाते का बकाया')} />
      <Panel>
        <PanelTitle
          action={
            <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(example)}`} download="farmers-example.csv" className="font-semibold text-accent underline underline-offset-4">
              {t('Download an example', 'नमूना फ़ाइल लें')}
            </a>
          }
        >
          {t('Choose a CSV file', 'CSV फ़ाइल चुनें')}
        </PanelTitle>
        <p className="mb-3 text-sm">
          {t('In Excel, choose "Save as" and CSV UTF-8. The first row holds these headings:', 'Excel में "Save as" से CSV UTF-8 चुनें। पहली पंक्ति में ये नाम हों:')} <code className="font-semibold wrap-anywhere">{importColumns.join(', ')}</code>
        </p>
        <p className="mb-4 text-sm text-muted">{t('Only the first four are needed. For a second field, repeat the phone in a new row. Dates are written 2026-04-10.', 'सिर्फ़ पहले चार ज़रूरी हैं। दूसरे खेत के लिए नई पंक्ति में वही फ़ोन लिखें। तारीख़ 2026-04-10 की तरह लिखें।')}</p>
        <input type="file" accept=".csv,text/csv" aria-label={t('CSV file', 'CSV फ़ाइल')} disabled={working} onChange={(event) => void choose(event.target.files?.[0])} className="block min-h-11 w-full text-sm" />
      </Panel>
      {file && file.missing.length > 0 && <Note>{t(`These headings are missing: ${file.missing.join(', ')}.`, `ये नाम नहीं मिले: ${file.missing.join(', ')}।`)}</Note>}
      {file && file.missing.length === 0 && !result && (
        <Panel index={1}>
          <PanelTitle>{t(plural(file.rows.length, 'row'), `${file.rows.length} पंक्तियाँ`)}</PanelTitle>
          <DataTable rows={file.rows.slice(0, 5)} rowKey={(row) => file.rows.indexOf(row)} columns={importColumns.map((name) => ({ label: name, value: (row: Record<string, string>) => row[name] || '-' }))} />
          <p className="my-4 text-sm">{t('The first 5 rows are shown. Farmers already saved keep their details.', 'पहली 5 पंक्तियाँ दिख रही हैं। पहले से सहेजे किसानों की जानकारी नहीं बदलेगी।')}</p>
          <Button disabled={working || file.rows.length === 0} onClick={save}>
            {t('Save them', 'सहेजें')}
          </Button>
        </Panel>
      )}
      <Problem error={failure} />
      {result && file && (
        <Panel index={1}>
          <PanelTitle>{working ? t(`${done} of ${file.rows.length} rows…`, `${file.rows.length} में से ${done} पंक्तियाँ…`) : t(`${done} of ${file.rows.length} rows read`, `${file.rows.length} में से ${done} पंक्तियाँ पढ़ीं`)}</PanelTitle>
          <Facts
            items={[
              [t('New farmers', 'नए किसान'), result.farmers],
              [t('Fields', 'खेत'), result.fields],
              [t('Old dues', 'पुराने बकाया'), result.dues],
              [t('Already saved', 'पहले से सहेजे'), result.known],
            ]}
          />
          {result.problems.length > 0 && (
            <div className="mt-5">
              <PanelTitle>{t('Correct these rows and import the file again', 'इन पंक्तियों को ठीक करके फ़ाइल फिर लाएँ')}</PanelTitle>
              <DataTable
                rows={result.problems}
                rowKey={(problem) => `${problem.row} ${problem.message}`}
                exportName="rows-to-correct"
                columns={[
                  { label: t('Row', 'पंक्ति'), value: (problem) => problem.row },
                  { label: t('Problem', 'समस्या'), value: (problem) => problem.message, wrap: true },
                ]}
              />
            </div>
          )}
          {!working && (
            <Button look="plain" onClick={() => void choose()}>
              {t('Choose another file', 'दूसरी फ़ाइल चुनें')}
            </Button>
          )}
        </Panel>
      )}
    </>
  )
}
