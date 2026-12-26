import { motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'
import { Card } from '../components/Card'
import { DatePicker } from '../components/DatePicker'
import { Field } from '../components/Field'
import { fieldProps } from '../components/fieldProps'
import { SubmitButton } from '../components/SubmitButton'
import { BodyText, Heading } from '../components/Words'
import { samplePhone, type Content } from '../content'
import type { Language } from '../languages'
import { cardIn, detailIn, formStagger, popIn, stagger } from '../motion'
import { rates } from '../rates'
import { areaUnits, crops, districts, emptyRequest, needsField, parsePhone, toRequest, validateRequest, type RequestForm } from '../requestForm'

const localToday = () => new Date().toLocaleDateString('en-CA')

type FormProps = { text: Content; language: Language; form: RequestForm; onChange: (form: RequestForm) => void; onSent: (id: number) => void }

function CallForm({ text, language, form, onChange, onSent }: FormProps) {
  const { labels, errors: errorText, ...page } = text.requestPage
  const formRef = useRef<HTMLFormElement>(null)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const errors = submitted ? validateRequest(form, localToday()) : {}

  const set = <Name extends keyof RequestForm>(name: Name, value: RequestForm[Name]) => onChange({ ...form, [name]: value })
  const errorFor = (name: keyof RequestForm) => errors[name] && errorText[errors[name]]

  /** Everything an input needs to stay in step with the form. */
  const bind = (name: Exclude<keyof RequestForm, 'isGroup'>) => ({
    ...fieldProps(name, errorFor(name)),
    value: form[name],
    onChange: (event: { target: { value: string } }) => set(name, event.target.value),
  })

  async function send() {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      onSent((await api<{ request_id: number }>('POST', '/public/requests', toRequest(form))).request_id)
    } catch (error) {
      setProblem(error instanceof ApiError && error.code === 'TOO_MANY_ATTEMPTS' ? page.tooMany : page.notSent)
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)

    const invalid = validateRequest(form, localToday())
    if (Object.keys(invalid).length === 0) return void send()

    const inputs = Array.from(formRef.current!.elements) as HTMLElement[]
    inputs.find((input) => input.id in invalid)?.focus()
  }

  return (
    <motion.form
      ref={formRef}
      noValidate
      onSubmit={submit}
      variants={stagger(formStagger, 0.35)}
      initial="hidden"
      animate="shown"
      className="grid gap-x-5 gap-y-5 sm:grid-cols-2"
    >
      <Field id="name" label={labels.name} error={errorFor('name')}>
        <input {...bind('name')} autoComplete="name" />
      </Field>
      <Field id="phone" label={labels.phone} error={errorFor('phone')}>
        <input {...bind('phone')} type="tel" autoComplete="tel" />
      </Field>
      <Field id="village" label={labels.village} error={errorFor('village')}>
        <input {...bind('village')} />
      </Field>
      <Field id="district" label={labels.district}>
        <select {...bind('district')}>
          {districts.map((district) => (
            <option key={district} value={district}>
              {page.districts[district]}
            </option>
          ))}
        </select>
      </Field>
      <Field id="machine" label={labels.machine} error={errorFor('machine')}>
        <select {...bind('machine')}>
          <option value="" disabled>
            {page.chooseMachine}
          </option>
          {rates.map(({ service }) => (
            <option key={service} value={service}>
              {text.rates.machines[service].name}
            </option>
          ))}
        </select>
      </Field>
      <Field id="date" label={labels.date} error={errorFor('date')}>
        <DatePicker id="date" name="date" language={language} value={form.date} onChange={(date) => set('date', date)} today={localToday()} min={localToday()} required error={errorFor('date')} />
      </Field>

      {needsField(form.machine) && (
        <>
          <Field id="crop" label={labels.crop}>
            <select {...bind('crop')}>
              {crops.map((crop) => (
                <option key={crop} value={crop}>
                  {page.crops[crop]}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field id="fieldSize" label={labels.fieldSize} error={errorFor('fieldSize')} hint={page.fieldSizeHint}>
              <input {...bind('fieldSize')} inputMode="decimal" />
            </Field>
            <Field id="unit" label={labels.unit}>
              <select {...bind('unit')}>
                {areaUnits.map((unit) => (
                  <option key={unit} value={unit}>
                    {page.units[unit]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </>
      )}

      <div className="sm:col-span-2">
        <Field id="note" label={labels.note}>
          <textarea {...bind('note')} rows={3} maxLength={500} className={`${fieldProps('note').className} py-2.5`} placeholder={page.notePlaceholder} />
        </Field>
      </div>

      <motion.label variants={detailIn} className="flex min-h-11 cursor-pointer items-start gap-3 sm:col-span-2">
        <input type="checkbox" checked={form.isGroup} onChange={(event) => set('isGroup', event.target.checked)} className="mt-1 size-5 shrink-0 accent-orange" />
        <span>
          <span className="font-semibold">{labels.isGroup}</span>
          <span className="block text-sm text-muted">{page.groupHint}</span>
        </span>
      </motion.label>

      <div className="sm:col-span-2">
        <div className="sm:w-56">
          <SubmitButton disabled={busy}>{page.send}</SubmitButton>
        </div>
        <p role="alert" className="mt-4 font-semibold text-error">
          {problem}
        </p>
        <motion.p variants={detailIn} className="mt-4 text-sm text-muted">
          {page.privacyNote}
        </motion.p>
      </div>
    </motion.form>
  )
}

function Confirmation({ text, form, id, onRestart }: { text: Content; form: RequestForm; id: number; onRestart: () => void }) {
  const { labels, ...page } = text.requestPage
  const titleRef = useRef<HTMLHeadingElement>(null)
  const machine = rates.find((rate) => rate.service === form.machine)!

  useEffect(() => titleRef.current?.focus(), [])

  const answers = [
    [labels.name, form.name],
    [labels.phone, parsePhone(form.phone)],
    [labels.village, `${form.village}, ${page.districts[form.district as (typeof districts)[number]]}`],
    [labels.machine, text.rates.machines[machine.service].name],
    [labels.date, new Date(`${form.date}T00:00`).toLocaleDateString([page.dateLocale, 'en-IN'], { day: 'numeric', month: 'long', year: 'numeric' })],
    ...(needsField(form.machine)
      ? [
          [labels.crop, page.crops[form.crop as (typeof crops)[number]]],
          [labels.fieldSize, `${form.fieldSize} ${page.units[form.unit as (typeof areaUnits)[number]]}`],
        ]
      : []),
    ...(form.note.trim() ? [[labels.note, form.note]] : []),
    ...(form.isGroup ? [[labels.isGroup, page.yes]] : []),
  ]

  return (
    <motion.div variants={stagger(formStagger)} initial="hidden" animate="shown">
      <motion.div variants={popIn} className="w-fit">
        <p className="-rotate-2 rounded-full bg-amber px-3 py-1 text-xs font-semibold">RQ-{id}</p>
      </motion.div>
      <motion.h2 variants={detailIn} ref={titleRef} tabIndex={-1} className="mt-4 text-2xl font-semibold outline-none">
        {page.doneTitle}
      </motion.h2>
      <motion.p variants={detailIn} className="mt-2 leading-relaxed text-muted">
        {page.doneBody}
      </motion.p>

      <dl className="mt-6 divide-y divide-ink/15 border-y border-ink/15">
        {answers.map(([label, answer]) => (
          <motion.div key={label} variants={detailIn} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr]">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-semibold break-words">{answer}</dd>
          </motion.div>
        ))}
      </dl>

      <button type="button" onClick={onRestart} className="mt-5 min-h-11 cursor-pointer font-semibold underline underline-offset-4">
        {page.restart}
      </button>
    </motion.div>
  )
}

export function RequestPage({ text, language }: { text: Content; language: Language }) {
  const page = text.requestPage
  const [form, setForm] = useState(emptyRequest)
  const [sentId, setSentId] = useState<number | null>(null)

  function restart() {
    setForm(emptyRequest)
    setSentId(null)
  }

  return (
    <div className="relative mx-auto max-w-6xl px-4 pt-8 pb-24 sm:px-8 sm:pt-12">
      <Heading as="h1" lines={[page.title]} />
      <BodyText className="mt-4 max-w-xl">{page.body}</BodyText>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
        {/* Not a Card: on phones the form is too tall to wait until a quarter of it is visible. */}
        <motion.div variants={cardIn} initial="hidden" animate="shown" className="card bg-cream p-5 sm:p-8">
          {sentId ? (
            <Confirmation text={text} form={form} id={sentId} onRestart={restart} />
          ) : (
            <CallForm text={text} language={language} form={form} onChange={setForm} onSent={setSentId} />
          )}
        </motion.div>

        <div className="space-y-6">
          <Card as="section" index={1} className="bg-amber p-6">
            <motion.h2 variants={detailIn} className="text-xl font-semibold">
              {page.talkTitle}
            </motion.h2>
            <motion.p variants={detailIn} className="mt-2 text-sm">
              {page.talkBody}
            </motion.p>
            <motion.p variants={popIn} className="mt-3 text-3xl font-semibold tabular-nums">
              {samplePhone}
            </motion.p>
            <motion.p variants={detailIn} className="mt-3 text-sm">
              {page.talkNote}
            </motion.p>
          </Card>

          <Card as="section" index={2} className="bg-sand p-6">
            <motion.h2 variants={detailIn} className="text-xl font-semibold">
              {page.nextTitle}
            </motion.h2>
            <ol className="mt-5 space-y-5">
              {page.nextSteps.map((step, index) => (
                <motion.li key={step.title} variants={stagger(formStagger)} className="flex gap-3">
                  <motion.span variants={popIn} className="grid size-8 shrink-0 place-items-center rounded-full border border-ink bg-cream text-sm font-semibold shadow-hard">{index + 1}</motion.span>
                  <motion.div variants={detailIn}>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-0.5 text-sm text-muted">{step.body}</p>
                  </motion.div>
                </motion.li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}
