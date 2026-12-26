import { Navigate, Route, Routes, useLocation } from 'react-router'
import { ApprovalsPage } from './manager/ApprovalsPage'
import { AssignPage } from './manager/AssignPage'
import { BookingPage } from './manager/BookingPage'
import { BookingsPage } from './manager/BookingsPage'
import { DashboardPage } from './manager/DashboardPage'
import { FarmerPage } from './manager/FarmerPage'
import { FarmersPage } from './manager/FarmersPage'
import { GiveToolPage } from './manager/GiveToolPage'
import { GroupsPage } from './manager/GroupsPage'
import { HarvestPage } from './manager/HarvestPage'
import { ImportPage } from './manager/ImportPage'
import { InvoicePage } from './manager/InvoicePage'
import { InvoicesPage } from './manager/InvoicesPage'
import { JobsPage } from './manager/JobsPage'
import { MessagesPage } from './manager/MessagesPage'
import { NewBookingPage } from './manager/NewBookingPage'
import { QueuePage } from './manager/QueuePage'
import { RainPage } from './manager/RainPage'
import { RequestsPage } from './manager/RequestsPage'
import { ReturnToolPage } from './manager/ReturnToolPage'
import { SchedulePage } from './manager/SchedulePage'
import { StatementPage } from './manager/StatementPage'
import { ToolsPage } from './manager/ToolsPage'
import { VillagesPage } from './manager/VillagesPage'
import { WorkshopPage } from './manager/WorkshopPage'
import { DuesPage } from './owner/DuesPage'
import { EquipmentPage } from './owner/EquipmentPage'
import { ExpensesPage } from './owner/ExpensesPage'
import { LoansPage } from './owner/LoansPage'
import { LogPage } from './owner/LogPage'
import { OwnerDashboardPage } from './owner/OwnerDashboardPage'
import { PayPage } from './owner/PayPage'
import { ProfitPage } from './owner/ProfitPage'
import { RatesPage } from './owner/RatesPage'
import { ReportsPage } from './owner/ReportsPage'
import { UsersPage } from './owner/UsersPage'
import { BreakdownAlert } from './mechanic/BreakdownAlert'
import { managerPath } from './staff'
import { StaffLayout } from './StaffLayout'

export default function StaffPortal({ role }: { role: 'manager' | 'owner' }) {
  const { pathname } = useLocation()
  return (
    <StaffLayout role={role}>
      {role === 'manager' && pathname !== managerPath('workshop') && <BreakdownAlert role="manager" />}
      {role === 'manager' ? (
        <Routes>
          <Route index element={<DashboardPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/new" element={<NewBookingPage />} />
          <Route path="bookings/:id" element={<BookingPage />} />
          <Route path="queue" element={<QueuePage />} />
          <Route path="schedule" element={<SchedulePage />} />
          <Route path="schedule/assign/:id" element={<AssignPage />} />
          <Route path="schedule/rain" element={<RainPage />} />
          <Route path="groups" element={<GroupsPage />} />
          <Route path="farmers" element={<FarmersPage />} />
          <Route path="farmers/import" element={<ImportPage />} />
          <Route path="farmers/:id" element={<FarmerPage />} />
          <Route path="farmers/:id/statement" element={<StatementPage />} />
          <Route path="villages" element={<VillagesPage />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="invoices/:id" element={<InvoicePage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="tools" element={<ToolsPage />} />
          <Route path="tools/give" element={<GiveToolPage />} />
          <Route path="tools/return/:id" element={<ReturnToolPage />} />
          <Route path="workshop" element={<WorkshopPage />} />
          <Route path="harvest" element={<HarvestPage />} />
          <Route path="messages" element={<MessagesPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="*" element={<Navigate to="/portal/manager" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route index element={<OwnerDashboardPage />} />
          <Route path="profit" element={<ProfitPage />} />
          <Route path="dues" element={<DuesPage />} />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route path="rates" element={<RatesPage />} />
          <Route path="pay" element={<PayPage />} />
          <Route path="expenses" element={<ExpensesPage showSeason />} />
          <Route path="loans" element={<LoansPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="log" element={<LogPage />} />
          <Route path="*" element={<Navigate to="/portal/owner" replace />} />
        </Routes>
      )}
    </StaffLayout>
  )
}
