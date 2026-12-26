# Product requirements | Agri equipment rentals

**Goal** — Give Dharti staff a shared schedule and farmers a bill they can verify. Preserve the history of each request, job and payment.

## Mechanic backend available today

Mechanics share a workshop queue. Enter a machine's service threshold and meter reading, then report a breakdown or start service. A reading 80 hours past service appears first ahead of machines due soon. A missing belt keeps the repair open until the mechanic receives stock, resumes work and records its use. Closing the ticket deducts stock once and adds its cost to machine history. The buying list shows the quantities and cost to reach minimum stock.

The P1 fleet integrations below still need operator reports and readings, attachments, dispatch blocks, reassignment and notifications. The workshop does not change rental availability.

## Users

Managers handle intake, dispatch and collections. Operators record assigned work on phones. Farmers confirm measurements and receive messages and bills. Mechanics maintain the fleet. Owners control access, pricing and financial reporting.

### Sign-in available today

The [API](AUTH.md) accepts email and password for the owner, manager, operator, mechanic and demo farmer. All five can view their own account, change their password and sign out. Only the owner can list and edit staff. The staff list excludes farmers.

A farmer can create their own account through the API. No other role can be created this way. Staff accounts are already in the system and the owner, as admin, controls them.

The demo farmer can test sign-in before the P2 portal exists. A rental will still be possible without a farmer account. SMS codes and self-service screens remain planned.

### Farmer records available today

Managers and owners can save farmers and fields, and find them by name, village or phone. Bigha is converted to acres once using the district factor. A signed-in farmer can add their own profile and fields. Staff link a returning farmer's account after a phone call. Requests, booking creation, bills and tool hire are not built yet.

### Field work available today

Through the API, operators can see their assigned bookings, record meter readings, time lost, acres and photos, capture the farmer's answer, log diesel, see their hours and ask for leave. A manager or owner settles disputes and decides leave. Repeating a request after a lost connection does not record the work twice. Breakdown reports, operator pay, the phone screens, dispatch and billing are planned, so bookings come from demo data for now.

## Delivery priorities

| Release | Required capability | Acceptance check |
|---|---|---|
| P0 · Intake | Staff sign-in, role permissions, farmer and field records, phone, missed call, WhatsApp and group requests | A missed call stays visible until resolved. A returning farmer can reuse a field saved in acres using its district conversion. |
| P0 · Dispatch | Equipment register, availability, queue order, group pricing, travel, operator leave and rain rescheduling | Two simultaneous requests for one tractor yield one reservation. Staff see the conflict and retain the other request in the queue. |
| P0 · Confirmation | Prepare a simple Hindi message with service, date, time and agreed rate | Staff can share the message manually and regenerate it after a schedule change. |
| P0 · Field work | Record meter start/end, excluded downtime, actual acres, completion photo, farmer approval and dispute resolution by a manager or owner | Work cannot be billed before farmer approval or a recorded dispute resolution. A 4-hour meter difference with 1 approved idle hour bills 3 hours. |
| P0 · Collections | Itemized GST-exempt farm hire, cash, UPI, partial payments, credit and reminders | Three seed-drilled acres cost ₹2,700. Collecting ₹1,000 leaves ₹1,700 due. A retried payment counts once. |
| P1 · Tools | Track custody, checkout and return condition, overdue days, damage and refunds | Three days late appear separately. ₹250 damage against ₹1,000 leaves ₹750 refundable. |
| P1 · Fleet | Log diesel per job and machine, service by engine hours, stock spares and report breakdowns | A breakdown alerts the mechanic, blocks new assignments and identifies affected farmers for notification. |
| P1 · Operations | Operator hours and pay, straw reaper follow-ups and owner reports | Each harvest creates a follow-up request. Owners can export daily, weekly and seasonal machine income, costs, utilization and village dues. |
| P2 · Integrations and finance | Automated Hindi SMS/WhatsApp reminders, public website, farmer self-service, loan EMIs and subsidy claims | Paid bills stop generating reminders. The owner can track the new harvester's 40% claim through receipt. |

## Business defaults from the brief

| Rental | Standard rate |
|---|---:|
| Tractor and rotavator including operator and diesel | ₹1,000/hour |
| Seed drill with tractor and operator | ₹900/acre |
| Combine harvester | ₹2,000/acre |
| Small tool | ₹300/day plus ₹1,000 refundable deposit |

**Decisions to confirm** — District conversion factors ([researched values](BIGHA.md) need a local check), travel times and late-day rates. Keep these configurable. The MVP records payments manually and requires no payment gateway or farmer account.

**Screens** — The [wireframes](wireframes/README.md) show planned screens for every role, marked with the release priorities above. Offline use on operator phones is a proposal shown there and is not yet a requirement.

[Summary](SUMMARY.md) · [Architecture](HLD.md)
