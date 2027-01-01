import { api } from '../../api'
import { useCached } from '../../offline/usePortal'
import { isCode } from '../live'
import type { Page } from '../operator/work'

export type District = { id: number; state: string; name: string; acres_per_bigha: string | null; bigha_size_id: number | null }
export type FarmerField = { id: number; name: string | null; crop: string; input_area: string; unit: 'bigha' | 'acre'; acres_per_unit: string; area_acres: string }
export type FarmerSummary = { id: number; name: string; phone: string; village: string; district: District; has_account: boolean; field_count: number; total_acres: string }
export type FarmerProfile = FarmerSummary & { fields: FarmerField[] }

/** The signed-in farmer's record. `isNew` means the account has no record yet. */
export function useMyFarmer() {
  const { data, error, reload } = useCached<FarmerProfile>('/me/farmer', cache => cache.farmer)
  return { farmer: data, isNew: isCode(error, 'PROFILE_MISSING'), error, reload }
}

/** "Near the well · Wheat", or only the crop when the field has no name. */
export const fieldText = (field: { name: string | null; crop: string }, label: (value: string) => string) => [field.name, label(field.crop)].filter(Boolean).join(' · ')
export const districtOptions = (districts: District[]) => districts.map((district) => ({ value: String(district.id), label: `${district.name}, ${district.state}` }))

/** The saved farmer with this 10-digit number, for staff. */
export async function findByPhone(phone: string | null) {
  if (!phone) return null
  const { items } = await api<Page<FarmerSummary>>('GET', `/farmers?search=${phone}&limit=5`)
  const found = items.find((farmer) => farmer.phone === phone)
  return found ? api<FarmerProfile>('GET', `/farmers/${found.id}`) : null
}
