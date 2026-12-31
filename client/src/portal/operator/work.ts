import type { Words } from '../data'

export type Basis = 'hour' | 'acre' | 'week' | 'month'
export type Booking = {
  id: number
  status: string
  service: string
  requested_date: string
  received_at: string
  leave_at: string | null
  back_at: string | null
  start_at: string | null
  end_at: string | null
  rate: string
  basis: Basis
  units: number | null // weeks or months of a hire
  discount_percent: number // already taken off the rate
  return_until: string | null
  ready_at: string | null // when the machines of a hire can go out again
  farmer: { id: number; name: string; phone: string; village: string }
  field: { id: number; name: string | null; crop: string; area_acres: string }
  group: { id: number; name: string } | null
  request_id: number | null
  wait_reason: string | null
  continues_id: number | null // the booking whose unfinished work this is
  resources: { id: number; kind: string; name: string | null }[]
  meter: { equipment_id: number; equipment: string; last_reading: string | null } | null
}
/** Time the work stood still with the engine off, so the meter did not count it. */
export type Pause = { id: number; reason: keyof typeof pauseNames; note: string | null; started_at: string; ended_at: string | null; hours: string | null }
export type Job = {
  id: number
  booking_id: number
  status: 'running' | 'awaiting_approval' | 'disputed' | 'approved' | 'invoiced' | 'stopped'
  version: number
  meter_start: string
  meter_end: string | null
  earlier_hours: string // on a machine that was replaced
  idle_hours: string | null
  idle_reason: string | null
  approved_idle_hours: string | null
  pauses: Pause[]
  actual_acres: string | null
  note: string | null
  photo_id: number | null
  photos: { id: number; filename: string }[]
  dispute_reason: string | null
  billing: { basis: Basis; quantity: string; rate: string; amount: string } | null
}
export type Bill = { id: number; total: string; paid: string; balance: string }
export type Work = { booking: Booking; broken: boolean; job: Job | null; bill: Bill | null }
export type Page<Item> = { items: Item[]; next_cursor: number | null }

export const pauseNames = {
  rain: ['Rain', 'बारिश'],
  wet_field: ['Field too wet', 'खेत बहुत गीला'],
  fuel: ['Waiting for diesel', 'डीज़ल का इंतज़ार'],
  waiting: ['Waiting for the farmer', 'किसान का इंतज़ार'],
  other: ['Other reason', 'कोई और कारण'],
  breakdown: ['Machine broke down', 'मशीन ख़राब हुई'],
} satisfies Record<string, Words>
/** After these the operator goes on without the manager. */
export const shortStops = ['rain', 'wet_field', 'fuel', 'waiting', 'other'] as const
export const openPause = (job: Job | null) => (job?.status === 'running' ? job.pauses.find(({ ended_at }) => !ended_at) : undefined)
/** "1.5 (Rain, Waiting for diesel)", or nothing when the work never stood still. */
export function pauseText({ pauses }: Pick<Job, 'pauses'>, t: (...words: Words) => string) {
  const reasons = [...new Set(pauses.map(({ reason }) => t(...pauseNames[reason])))]
  return reasons.length ? `${Math.round(pauses.reduce((sum, { hours }) => sum + Number(hours), 0) * 100) / 100} (${reasons.join(', ')})` : ''
}
/** Hours since a time, for a form that is filled in already. */
export const hoursSince = (time: string) => Math.max(0.01, Math.round((Date.now() - Date.parse(time)) / 36_000) / 100)

/** Paid by whole weeks or months, whatever is done in them. */
export const isHire = ({ basis }: { basis: Basis }) => basis === 'week' || basis === 'month'
/** "3 acres" or "2 weeks" */
export const quantityText = (quantity: string | number, basis: Basis, label: (value: string) => string) => `${Number(quantity)} ${label(Number(quantity) === 1 ? basis : `${basis}s`)}`

export const machinesOf = (booking: Booking) =>
  booking.resources
    .filter(({ kind }) => kind !== 'operator')
    .map(({ name }) => name)
    .join(' + ')
/** "3105.00 - 3108.00", and the hours on a machine that was replaced during the job. */
export const meterText = (job: Pick<Job, 'meter_start' | 'meter_end' | 'earlier_hours'>, hours: string) =>
  `${job.meter_start} - ${job.meter_end ?? ''}${Number(job.earlier_hours) ? ` + ${Number(job.earlier_hours)} ${hours}` : ''}`
export const operatorOf = (booking: Booking) => booking.resources.find(({ kind }) => kind === 'operator')?.name ?? ''
export const photoUrl = (job: Job, photo: number) => `/api/v1/jobs/${job.id}/photos/${photo}`

const LONGEST_SIDE = 1600

/** Phone photos are often over the server's 5 MB limit. This makes a smaller JPEG for storage. */
export async function smallJpeg(file: File) {
  if (!file.type.startsWith('image/') || !file.size) throw new Error('BAD_PHOTO')
  const image = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    blob => blob && blob.size <= 5 * 1024 * 1024 ? resolve(blob) : reject(new Error('BAD_PHOTO')), 'image/jpeg', 0.85,
  ))
}
