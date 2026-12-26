export type Booking = {
  id: number
  status: string
  service: string
  requested_date: string
  leave_at: string | null
  start_at: string | null
  end_at: string | null
  rate: string
  basis: 'hour' | 'acre'
  farmer: { id: number; name: string; phone: string; village: string }
  field: { id: number; crop: string; area_acres: string }
  resources: { id: number; kind: string; name: string | null }[]
  meter: { equipment_id: number; equipment: string; last_reading: string | null } | null
}
export type Job = {
  id: number
  booking_id: number
  status: 'running' | 'awaiting_approval' | 'disputed' | 'approved' | 'invoiced'
  version: number
  meter_start: string
  meter_end: string | null
  idle_hours: string | null
  idle_reason: string | null
  approved_idle_hours: string | null
  actual_acres: string | null
  note: string | null
  photo_id: number | null
  photos: { id: number; filename: string }[]
  dispute_reason: string | null
  billing: { basis: 'hour' | 'acre'; quantity: string; rate: string; amount: string } | null
}
export type Work = { booking: Booking; job: Job | null }
export type Page<Item> = { items: Item[]; next_cursor: number | null }

export const machinesOf = (booking: Booking) =>
  booking.resources
    .filter(({ kind }) => kind !== 'operator')
    .map(({ name }) => name)
    .join(' + ')
export const photoUrl = (job: Job, photo: number) => `/api/v1/jobs/${job.id}/photos/${photo}`

const LONGEST_SIDE = 1600

/** Phone photos are often over the server's 5 MB limit. This makes a smaller JPEG and returns it as base64. */
export async function smallJpeg(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]
}
