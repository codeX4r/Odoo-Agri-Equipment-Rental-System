import { OperatorSync } from '../offline/FieldSync'
import { useContext } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import type { Language } from '../languages'
import { FarmerFieldsPage } from './farmer/FarmerFieldsPage'
import { FarmerHomePage } from './farmer/FarmerHomePage'
import { FarmerProfilePage } from './farmer/FarmerProfilePage'
import { FarmerBillsPage } from './farmer/FarmerBillsPage'
import { FarmerBookingsPage } from './farmer/FarmerBookingsPage'
import { FarmerRequestPage } from './farmer/FarmerRequestPage'
import { FarmerSchemesPage } from './farmer/FarmerSchemesPage'
import { BreakdownAlert } from './mechanic/BreakdownAlert'
import { MechanicHomePage } from './mechanic/MechanicHomePage'
import { MachineHistoryPage } from './mechanic/MachineHistoryPage'
import { PartsPage } from './mechanic/PartsPage'
import { ServicePage } from './mechanic/ServicePage'
import { TicketPage } from './mechanic/TicketPage'
import { TicketsPage } from './mechanic/TicketsPage'
import { DieselPage } from './operator/DieselPage'
import { HoursPage } from './operator/HoursPage'
import { LeavePage } from './operator/LeavePage'
import { MyJobsPage } from './operator/MyJobsPage'
import { WorkPage } from './operator/WorkPage'
import { StaffContext } from './staff'
import { StaffLayout } from './StaffLayout'

type Props = { role: 'mechanic' | 'operator' | 'farmer'; language: Language; setLanguage: (language: Language) => Promise<void> }

/** Portals that read and save real records through the API. */
export default function LivePortal({ role, language, setLanguage }: Props) {
  const staff = useContext(StaffContext)!
  const { search } = useLocation()
  // Farmers keep the language they chose on the public site. Staff keep the staff language.
  const words = role === 'farmer' ? { ...staff, language, setLanguage } : staff

  return (
    <StaffContext value={words}>
      <StaffLayout role={role}>
        {role === 'mechanic' && <BreakdownAlert role="mechanic" />}
        <OperatorSync>
          <Routes>
            {role === 'mechanic' && (
              <>
                <Route index element={<MechanicHomePage />} />
                <Route path="tickets" element={<TicketsPage />} />
                <Route path="tickets/:id" element={<TicketPage />} />
                <Route path="service" element={<ServicePage />} />
                <Route path="parts" element={<PartsPage />} />
                <Route path="history" element={<MachineHistoryPage />} />
              </>
            )}
            {role === 'operator' && (
              <>
                <Route index element={<MyJobsPage />} />
                <Route path="jobs/:id" element={<WorkPage />} />
                <Route path="diesel" element={<DieselPage />} />
                <Route path="hours" element={<HoursPage />} />
                <Route path="leave" element={<LeavePage />} />
              </>
            )}
            {role === 'farmer' && (
              <>
                <Route index element={<FarmerHomePage />} />
                <Route path="request" element={<FarmerRequestPage key={search} />} />
                <Route path="bookings" element={<FarmerBookingsPage />} />
                <Route path="bills" element={<FarmerBillsPage />} />
                <Route path="fields" element={<FarmerFieldsPage />} />
                <Route path="schemes" element={<FarmerSchemesPage />} />
                <Route path="profile" element={<FarmerProfilePage />} />
              </>
            )}
            <Route path="*" element={<Navigate to={`/portal/${role}`} replace />} />
          </Routes>
        </OperatorSync>
      </StaffLayout>
    </StaffContext>
  )
}
