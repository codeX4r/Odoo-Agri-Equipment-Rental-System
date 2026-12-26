import { isCode, useLoad } from '../live'

export type District = { id: number; state: string; name: string; acres_per_bigha: string; bigha_size_id: number | null }
export type FarmerField = { id: number; crop: string; input_area: string; unit: 'bigha' | 'acre'; acres_per_unit: string; area_acres: string }
export type FarmerSummary = { id: number; name: string; phone: string; village: string; district: District; has_account: boolean; field_count: number; total_acres: string }
export type FarmerProfile = FarmerSummary & { fields: FarmerField[] }

/** The signed-in farmer's record. `isNew` means the account has no record yet. */
export function useMyFarmer() {
  const { data, error, reload } = useLoad<FarmerProfile>('/me/farmer')
  return { farmer: data, isNew: isCode(error, 'PROFILE_MISSING'), error, reload }
}

export const districtOptions = (districts: District[]) => districts.map((district) => ({ value: String(district.id), label: `${district.name}, ${district.state}` }))
