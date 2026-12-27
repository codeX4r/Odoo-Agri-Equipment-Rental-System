import { useState } from 'react'
import { useLoad } from '../live'
import { Problem } from '../liveUi'
import { useStaff } from '../staff'
import { Input } from '../ui'
import type { District } from './farmer'

export type Places = { items: { state: string; districts: { id: number; name: string }[] }[] }

/** State first, then its districts. The form gets the ID of the district as `district`. */
export function PlaceInputs({ saved, hint }: { saved?: District; hint?: string }) {
  const { t, label } = useStaff()
  const { data, error } = useLoad<Places>('/places')
  const [state, setState] = useState(saved?.state ?? '')
  if (!data && error) return <Problem error={error} />

  const districts = data?.items.find((item) => item.state === state)?.districts ?? (saved ? [saved] : [])
  return (
    <>
      <Input
        name="state"
        label={t('State', 'राज्य')}
        value={state}
        onChange={setState}
        options={[{ value: '', label: t('Choose your state', 'अपना राज्य चुनें') }, ...(data?.items.map((item) => item.state) ?? (saved ? [saved.state] : [])).map((name) => ({ value: name, label: label(name) }))]}
      />
      <Input
        key={`${state} ${districts.length}`}
        name="district"
        label={t('District', 'ज़िला')}
        defaultValue={saved?.state === state ? String(saved.id) : ''}
        options={[{ value: '', label: state ? t('Choose your district', 'अपना ज़िला चुनें') : t('Choose your state first', 'पहले राज्य चुनें') }, ...districts.map(({ id, name }) => ({ value: String(id), label: name }))]}
        hint={hint}
      />
    </>
  )
}
