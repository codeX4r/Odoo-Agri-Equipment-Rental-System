export const districts = ['Indore', 'Dewas', 'Ujjain'] as const
export const crops = ['soybean', 'wheat', 'other'] as const
export const areaUnits = ['bigha', 'acre'] as const

export const emptyRequest = {
  name: '',
  phone: '',
  village: '',
  district: 'Indore',
  machine: '',
  crop: 'soybean',
  fieldSize: '',
  unit: 'bigha',
  date: '',
  note: '',
  isGroup: false,
}

export type RequestForm = typeof emptyRequest
export type RequestError = 'required' | 'phone' | 'fieldSize' | 'date'
export type RequestErrors = Partial<Record<keyof RequestForm, RequestError>>

/** Small tools go home with the farmer, so they need no field details. */
export const needsField = (machine: string) => machine !== 'tool'

export const withLatinDigits = (text: string) => text.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))

/** Returns the 10-digit Indian mobile number, or null when it is not one. */
export function parsePhone(input: string) {
  const digits = withLatinDigits(input).replace(/[\s()-]/g, '')
  return digits.match(/^(?:\+?91|0)?([6-9]\d{9})$/)?.[1] ?? null
}

export function parseFieldSize(input: string) {
  const text = withLatinDigits(input).trim()
  const size = Number(text)
  return /^\d*\.?\d+$/.test(text) && size > 0 ? size : null
}

/** `today` and the form date are both local dates written as YYYY-MM-DD. */
export function validateRequest(form: RequestForm, today: string): RequestErrors {
  const errors: RequestErrors = {}

  for (const field of ['name', 'phone', 'village', 'machine', 'date'] as const) {
    if (!form[field].trim()) errors[field] = 'required'
  }

  if (!errors.phone && !parsePhone(form.phone)) errors.phone = 'phone'
  if (!errors.date && form.date < today) errors.date = 'date'
  if (needsField(form.machine) && !parseFieldSize(form.fieldSize)) errors.fieldSize = 'fieldSize'

  return errors
}

const machineNames: Record<string, string> = { seedDrill: 'seed_drill', strawReaper: 'straw_reaper' }

/** The checked form as the server wants it. */
export function toRequest(form: RequestForm) {
  const crop = form.crop[0].toUpperCase() + form.crop.slice(1)
  return {
    name: form.name.trim(),
    phone: parsePhone(form.phone),
    village: form.village.trim(),
    district: form.district,
    machine: machineNames[form.machine] ?? form.machine,
    wanted_date: form.date,
    is_group: form.isGroup,
    ...(form.note.trim() && { note: form.note.trim() }),
    ...(needsField(form.machine) && { crop, input_area: String(parseFieldSize(form.fieldSize)), unit: form.unit }),
  }
}
