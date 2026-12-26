import type { Service } from '../manager/office'
import { useStaff } from '../staff'

/** The machines wanted at the same time. The same one twice is two machines. */
export const MAX_TOGETHER = 5
/** "2 × Rotavator, Harvester" */
export function useMachineNames() {
  const { label } = useStaff()
  return (machines: Service[]) =>
    [...new Set(machines)]
      .map((machine) => {
        const count = machines.filter((other) => other === machine).length
        return count > 1 ? `${count} × ${label(machine)}` : label(machine)
      })
      .join(', ')
}
