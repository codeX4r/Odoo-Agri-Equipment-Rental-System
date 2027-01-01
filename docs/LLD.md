# Low-level design

## Seed drill booking example

![A booking reserves all three resources together or stays queued. Approved work leads to an invoice and payment.](diagrams/lld.svg)

[Open the full-size booking diagram](diagrams/lld.svg)

PostgreSQL tables for the [architecture](HLD.md), managed with Prisma. Each row has an internal ID. Foreign keys below use the suffix `_id`.

## Data model

### Built

| Table | Key fields and constraints |
|---|---|
| users | name, unique email (required, lower case, used to sign in), optional unique phone (10 digits, contact only), role, password_hash, must_change_password, active |
| sessions | token_hash (primary key), user_id, expires_at. Only a hash of the cookie is stored. |
| bigha_sizes | unique code, state, area, square_feet, acres_per_bigha, reliability (`OFFICIAL`, `COMMON`, `DISPUTED`), note, source_url. Filled by a migration. See [bigha sizes](BIGHA.md). |
| districts | state, name (unique together), acres_per_bigha (above 0, empty until the owner sets it), bigha_size_id (empty when the owner typed a local factor). A migration loads 790 districts of all states from [Wikipedia](https://en.wikipedia.org/wiki/List_of_districts_in_India). |
| farmers | optional unique user_id for portal access, name, unique phone (10 digits), village, district_id |
| fields | farmer_id, optional name (a place the operator can find), crop, input_area, unit, acres_per_unit, area_acres. The factor used is saved with the field. |
| equipment | unique code, meter_hours (last reading, null without an hour meter), in_use |
| service_rates | service (primary key), basis, rate, confirmed. Filled by a migration with the prices from the brief. This is the usual price, which the office uses. |
| other_rates | service and basis (primary key), rate, confirmed. Prices of the other ways a farmer can book. `basis` is `HOUR`, `ACRE`, `WEEK` or `MONTH`. |
| requests | channel, optional field_id (sent by a signed-in farmer), phone (required), name, village, district, machine, crop, input_area, unit, wanted_date, is_group, note, status, close_reason, received_at |
| booking_groups | name, contact_id, optional unique request_id, families, service, agreed_rate, received_at |
| resources | kind, equipment_id or operator_id, never both. One resource per machine or operator. |
| bookings | field_id, service, requested_date, received_at, rate, basis, status, start_at, end_at, crop, optional request_id and group_id, wait_reason, units (weeks or months of a hire, otherwise null), discount_percent (already taken off `rate`). The farmer comes from the field. `crop` is the crop this time, because a field changes crop with the season. |
| booking_events | booking_id, user_id, action, detail, created_at. Who changed a booking and why. |
| slots | booking_id, resource_id, busy_from, busy_until (travel included), active, released, and for a machine on a hire return_until and ready_at. `slots_no_overlap` refuses two active slots of one resource at the same time. |
| job_pauses | job_id, reason (RAIN, WET_FIELD, FUEL, WAITING, OTHER or BREAKDOWN), note, who and when for start and end, hours as the operator reported them. A partial unique index allows one open pause per job. |
| jobs | unique booking_id, equipment_id, status, version, meter_start, meter_end, idle_hours and idle_reason (as reported), approved_idle_hours (used for billing), actual_acres, note, photo_id, approval_basis, farmer_confirmed, dispute_reason, resolution_reason, optional payout_id, earlier_hours, and who and when for each step |
| job_parts | job_id, equipment_id, meter_start, meter_end of a machine that was replaced during the job |
| job_photos | job_id, filename, content_type, unique storage_key (the photo's name in Cloudflare R2), uploaded_by |
| fuel_fills | equipment_id, optional job_id, litres, cost, filled_at, filled_by, cancelled_at, cancel_reason |
| invoices | farmer_id, total, paid, promised_on, reminded_at, old_due, note, cancelled_at, cancel_reason. Checks keep paid between 0 and total, and 0 on a cancelled bill. |
| invoice_lines | job_id, invoice_id, active, with one active line per job so work is billed once, service, basis, quantity, rate, amount |
| payments | invoice_id, amount, method, reference (UPI and online, unique among payments that are not cancelled), received_at, received_by, cancelled_at, cancel_reason, handover_id |
| online_orders | id (from the gateway), invoice_id, amount, created_at, paid_at. The server fixes the bill and the amount before the payment page opens. |
| cash_handovers | operator_id, amount, received_at, received_by. Its payments point to it, so cash is handed over once. |
| notices | kind, farmer_id, booking_id or invoice_id, was_at, sent_at, sent_by. Something new about a booking or bill replaces its unshared notice. |
| activities | user_id, action, record_id, detail, created_at. Written in the same transaction as every business change, never edited. A retried request is logged once, and passwords never are. |
| settings | One row: tool_day_rate, tool_late_rate, tool_deposit, operator_wage, work_day_hours, tractor_litres, harvester_litres, straw_reaper_litres, acre_discount_from, acre_discount_percent |
| machine_buffers | One row for each kind of machine: return_days, maintenance_days (0 to 30). Tractor, seed drill and straw reaper 1 + 1, harvester 1 + 3. |
| tools | unique code, kind, in_repair |
| tool_loans | tool_id, farmer_id, optional request_id, out_on, due_on, condition_out, day_rate, late_rate and deposit (copied when it goes out), returned_at, condition_in, hire, late_charge, damage, refund, collected. A partial unique index allows one open loan per tool. |
| follow_ups | unique harvest_id, optional unique reaper_id (both bookings), status, note |
| payouts | operator_id, hours, wage, amount, paid_at, paid_by. Each paid job has its `payout_id`. |
| villages | key (lower-case name), travel_minutes from the yard, one way |
| loans | equipment_id, bank, emi, due_day, next_due, left |
| loan_payments | loan_id, due_on (one payment per instalment), amount, paid_on, recorded_by, cancelled_at |
| subsidies | unique equipment_id, price, percent, stage, received (set only at the last stage) |
| subsidy_steps | subsidy_id, stage, done_on, note, user_id |
| operator_leaves | operator_id, from_date, to_date (both included), reason, status, decided_by, decided_at |
| invoice_tools | invoice_id, tool_loan_id, amount, active. What a returned tool cost, on a bill. A partial unique index allows one active charge per loan. |
| village_drives | from_key, to_key (primary key, in alphabetical order), minutes |
| push_subscriptions | endpoint (primary key), user_id, p256dh, auth |
| idempotency_keys | user_id, route and key (primary key), request_hash, status, response. Kept, so late retries stay safe. |

Roles are `OWNER`, `MANAGER`, `OPERATOR`, `MECHANIC` and `FARMER`. All five use email and password. A farmer can have an account in `users`, a rental record in `farmers`, or both linked by `user_id`.

### Workshop rules

- `service_plans` uses an uppercase machine code as its key. The `equipment` row with the same code is the bookable side of that machine. A reading or a new tractor, harvester or straw reaper saved on one side is saved on the other. Meters cannot decrease. Remaining hours below zero are overdue, 0 through 50 are due soon.
- `maintenance_tickets` snapshots the opening meter. A partial unique index allows one unfinished ticket per machine. Breakdowns start at `reported`, service at `in_repair`. Reported or waiting tickets enter repair. Repairs can enter `waiting_for_part` or finish as `fixed`. Each transition appends a timestamp and the signed-in mechanic to `maintenance_events`.
- Closing requires every requested part and, for service, a new threshold above the meter. Conditional updates protect status and stock. Deduct `spare_parts` in ID order, snapshot quantities and INR unit prices in `part_usage` and store the total on the ticket. A failure rolls back the entire write.
- `mechanic_requests` stores the submitted JSON and response under the mechanic, route and idempotency key in that same transaction.

### Account rules

- A farmer signs up with a mobile number, village and district. The account and farmer record are saved together, unless staff already have that number. Then staff connect them. Fields in a district without a bigha size are entered in acres.
- Only farmers can create an account through the API. The server sets the role to `FARMER` and rejects unknown fields, including `role`. Only the owner creates owner, manager, operator and mechanic accounts, each with a temporary password.
- Hash passwords individually with Argon2id. New and temporary passwords through the API require 10–128 characters. Only the non-production seed allows 5–128 characters and sets `must_change_password` to false for new demo accounts.
- Each login creates a separate 12-hour session. Logout ends that session. A password change clears all sessions and issues a fresh one to the caller. Blocking staff, setting a temporary password or submitting a role update revokes all sessions for that user.
- A temporary password permits viewing the current account, changing the password and signing out. Other protected routes require a password change first.
- Only owners list and update staff. Farmer accounts are listed separately. The owner can rename, block or reset them, but a farmer account never becomes a staff account. Owners cannot block themselves, assign themselves a role or reset their own password through staff management. A transaction locks owner rows and requires at least one active owner after an update.
- Within a 15-minute window, five failed logins block further attempts for that email and IP pair. Fifty failures block the IP across emails. Registration allows 50 requests per IP in the same window. Counters are kept in Redis with a 15-minute expiry, not in PostgreSQL. If Redis is down, login and registration return 503 while existing sessions keep working.

See the [authentication walkthrough](AUTH.md) for the order of checks and error cases.

### Farmer and field rules

- `area_acres = input_area × acres_per_unit`, rounded half up to 2 decimals. The factor is 1 for acres and the district factor for bigha.
- Changing a district factor or moving a farmer leaves saved fields unchanged. Changing a field's area or unit converts it again with the current factor.
- Phone numbers are not verified by SMS. A farmer who enters a phone that is already saved gets 409 and is never linked automatically. Staff confirm by phone, then link the account.
- The farmer's own routes take no farmer ID. The record is found from the session, and a field must belong to it. Only staff can change a farmer's phone.

### Field work rules (built)

- An operator is assigned through an active slot on their resource. Every operator query filters on it, so reassignment ends access at once.
- A change locks the booking row first, then checks access, the idempotency key, the version and the status. Dispatch locks the same row.
- The hour meter belongs to the tractor for tractor, rotavator and seed drill work, otherwise to the harvester or straw reaper. A start reading cannot be below the machine's last one. A machine runs one job at a time.
- A farmer's approval and a manager's dispute resolution both complete the booking and lock the measurements. A resolution stores its own idle hours next to the reported ones and can correct the acres. It is never recorded as farmer consent. Database checks require a photo, readings and an approver on approved jobs.
- Photos are JPEG or PNG up to 5 MB, saved in Cloudflare R2 under random names. The API checks access and then sends the photo itself, and never shows its R2 address. The bucket is public, so anyone who learned an address could open that photo. If saving the job fails after an upload, the unused photo stays in the bucket.
- Work hours come from finished jobs of the assigned operator: meter end − meter start, with lost hours shown separately. Pay covers every hour on the meter of approved work, also when the machine was stuck. Travel is not on the meter and is not paid. A job is paid once.
- Leave cannot be approved while the operator has scheduled or running work on those days. Dispatch checks approved leave when it schedules.

### Planned

| Table | Key fields and constraints |
|---|---|
| requests, added columns | provider, provider_event_id. Unique together when present. |
| maintenance_tickets, added column | mechanic_id, so mechanics see only their assigned tickets |

## State transitions

```text
Request   new -> callback -> converted | closed  (callback may be skipped)
Booking   queued -> scheduled -> in_progress -> completed
          scheduled -> queued (rain or breakdown)
          queued or scheduled -> cancelled
Job       running -> awaiting_approval -> approved -> invoiced
          awaiting_approval -> disputed -> approved (manager or owner)
Leave     pending -> approved | rejected
Invoice   unpaid -> partial -> paid  (full payment may skip partial)
          unpaid -> cancelled  (its jobs return to approved)
```

All of these are built. The booking steps from scheduled to completed happen through the job. The invoice status is worked out from `paid` and `total`.

## Scheduling transaction

1. The queue follows the original receipt time, then ID, separately for each service. Rescheduling keeps it. Serving someone before people who asked earlier and wanted the work by that day needs a reason, which goes in `booking_events`.
2. A tractor or rotavator job needs a tractor and an operator, seed drilling also a drill, and harvesting or straw reaping its own machine and an operator. A machine with an open workshop ticket cannot be used, unless the mechanic's `ready_at` is before the slot. Approved leave and machines out of use also block. Travel is added before and after the work, using the time saved for the village, or 30 minutes each way. The first time a manager enters for a village is remembered. Later ones change only that booking.
3. Lock the booking, then the resource rows and operators in ascending ID order, and check again. Intervals are half open, so slots can meet.
4. The exclusion constraint `slots_no_overlap` is the last guard. It uses `int4range` for the resource, so it needs no `btree_gist` extension. All slots, the booking and its history are saved in one transaction.
5. A farmer's own booking follows the same steps in one transaction. [free-times.ts](../server/src/lib/free-times.ts) lists each full hour from 6 am that ends by 6 pm. `free` is the smallest number of free machines, drills or operators the work needs. A time is `kept` when taking it would leave fewer places that day than farmers waiting in the same queue for that day or earlier. The day is counted in pieces as long as this work, so it is an estimate. A queued booking of the same farmer, field and work is scheduled instead of making a second one, and an open request for it is marked as booked.
6. A hire by the week or month runs from 6 am on the first day to 6 pm on the last. Each machine is held until its own `ready_at`, the start of the day after the `return_days` and `maintenance_days` of its kind in `machine_buffers`, so a drill can be free before the tractor of the same hire. The operator is held only until the hire ends. Units are ceil(days ÷ 7), or the calendar months started, so 5 January to 4 February is one month. Every machine must be free from the first day to its `ready_at`. A set is kept for each farmer who asked earlier for a hire, and one more when others wait for shorter work. The rules are in [hire.ts](../server/src/lib/hire.ts).
7. A conflict rolls everything back and returns 409, so a failed move keeps the old schedule. Rain requeue releases the slots of all chosen bookings or none.

## Fast reads and writes

Each trip to Neon took about 0.14 seconds when measured from the development computer, so the number of trips decides how long a page takes.

- A list never asks the database once per row. Queue places, pay and message texts are read for the whole list, and rows are matched by key.
- Reads that do not depend on each other run side by side (`together` in [db.ts](../server/src/db.ts)). Inside a transaction they run in order, because it has one connection.
- A list never asks the database once per row: records and what belongs to them are read in one query, and the rest is looked up by id in memory.
- Database connections stay open for four minutes, because opening one to Neon takes much longer than a query. Requests that arrive together share one read of the session, which is not kept afterwards.
- The website keeps the last answer of each page in memory for a minute and shows it while it reads again. Any change, sign-in or sign-out forgets all of them.
- Checking many times or days uses one read of the machines and their slots ([machines.ts](../server/src/lib/machines.ts)).
- Moving bookings on a rainy day, adding families to a group and paying several bills save all rows together. The drives between jobs are worked out in memory and saved with at most two updates ([travel.ts](../server/src/lib/travel.ts)).
- Records and what they include are read in one trip with `relationJoins`, a preview feature of Prisma 7. Removing it from `schema.prisma` changes only the speed.

## Work and billing rules

- Convert bigha using the configured district factor. Reject unknown factors. Use decimal quantities and round invoice lines to paise.
- Require nondecreasing meter readings and a completion photo. Only the farmer can approve or dispute finished work from the farmer portal (`POST /jobs/{id}/approve` and `/dispute` require `FARMER` and check record ownership). Approving marks the booking complete, records the farmer's consent and creates the invoice in the same transaction (`job.status = INVOICED`) so the farmer can enter the payment amount immediately. A manager's dispute resolution records final idle hours, actual actor, reason and server timestamp, never fabricates farmer consent, marks the booking complete and leaves the job `APPROVED` for review/billing. A second invoice for the job is blocked.
- Hourly quantity = meter end − meter start + hours on a replaced machine − approved idle hours. Reject idle time outside the meter difference. Acreage jobs use verified acres. A hire uses its agreed units, whatever the meter shows, and has no rest to do later.
- Time a running job stands still is kept in `job_pauses`, apart from idle hours. The engine is off, so the meter never counted it and it is not taken off the bill again. It earns the operator no meter hours either. After a short stop the operator reports the lost hours and goes on alone. A breakdown report opens a pause that ends only when the ticket is fixed or the job has another machine ([pauses.ts](../server/src/lib/pauses.ts)).
- Finishing a hire early moves `return_until` and `ready_at` forward, counted from the real last day. They never move later, because the next work may already be booked.
- Seed drill example — 3 × ₹900 = ₹2,700. A ₹1,000 receipt reduces the invoice balance to ₹1,700. Credit is an outstanding balance.
- Tool hire = days from out to due × day rate. Late days = max(0, local return date − due date). Charge separately. Refund = max(0, deposit − damage). Record excess damage separately. The charge goes on a bill when the tool is back: a paid one for cash or UPI, or the farmer's newest unpaid bill when they pay later. A late tool that is still out is shown next to money owed, because its charge grows every day.
- Income of a machine is the approved work finished in the period, billed or not, on the machine whose meter was read. Its cost is diesel filled, parts used in finished repairs and wages. Busy share = hours on the meter ÷ (days so far × `work_day_hours`). Seed drills are not included. Loan payments are shown apart, never as a running cost.
- `slots.released` marks work that is over. Finishing or stopping work sets it, so the machine and operator can be promised again at once. The machines of a finished hire are the exception until `ready_at`. The overlap constraint only covers active slots that are not released.
- The drive between two jobs is 0 in the same village, the saved drive between two villages, or the way through the yard, whichever is shorter. Moving a booking gives its neighbours their drive back.
- Work that cannot go on is `STOPPED` when nothing was done. Its booking is cancelled and a new one (`continues_id`) keeps the request time, price and group. Unfinished work gets the same kind of booking with the acres left in `bookings.acres`.
- A request gives its early place only to the phone number that asked, and a group only to as many bookings as it has families.
- At startup and every hour, the server prepares reminders for unpaid bills older than a week, except those reminded this week or promised for a later day. Automatic preparation waits up to 15 seconds to acquire a transaction while the hosted database wakes up. The execution timeout is unchanged.
- The hours on the meter of a job cannot be more than the hours since it started. Up to 24 are always accepted, because work may be entered later the same day.
- A job that moved to another machine gives each machine its own hours, and income by its share of the hours.
- Online payment runs in test mode only ([gateway.ts](../server/src/lib/gateway.ts)). A payment counts when Razorpay's signature over the order made here is right, and once for each order. Without Razorpay keys the test page of the website confirms the order. Live keys are refused.
- Operators cannot approve or dispute jobs. They record only cash the farmer hands them for their own approved jobs. It stays on their name until the office counts it. UPI and other payments are recorded by the office or made by the farmer.
- An instalment is due on the same day each month, or the last day of a shorter month. Only the last one can be taken back.
- Money collected in the field goes on the bill that holds the job. Without one, the server bills that job alone, so other approved work of the farmer gets its own bill.
- When the operator finishes a harvest, a follow-up is added in the same transaction, once ([follow-ups.ts](../server/src/lib/follow-ups.ts)). It does not wait for the approval, because stubble is burnt within days.
- A new straw reaper booking, by the farmer or the office, is joined to the last harvest of that field in the past 45 days, and sets the follow-up to `BOOKED`. A straw reaper booked before the harvest ended is joined at the finish. Cancelling it sets the follow-up back to `OPEN`, and the farmer is offered one again.
- A breakdown report opens a ticket on the machine of the booking, with `booking_id` for the village and district and `contact_phone` for the operator beside it. `assigned_to_id` is empty until the office chooses a mechanic. Until then only the office sees it, afterwards only that mechanic can work on it. Bookings stay until the manager moves them, so each farmer is told.

- Nothing billed, paid or filled is deleted. A mistake is cancelled with a reason, stays in the records and leaves every total.
- Diesel check = litres filled ÷ (hours on the meter × normal litres for that kind). More than 1.25 is pointed out. The normal values are samples.

## Access rules

Apply the [PRD permission hierarchy](PRD.md#role-permissions) in shared server methods and in every query. Owner has all actions. Manager inherits every operational action, including ticket assignment, work recording and approvals, but cannot use Owner-only administration. Operator access follows the job's currently assigned operator. The workshop is not there yet: all mechanics share one queue, and Owner and Manager can only read it. Planned mechanic ticket access requires `mechanic_id` to match the signed-in mechanic; related machine history and parts access is limited to supporting assigned tickets. Lists, counts, search, attachments and exports must not reveal other tickets. Farmer access follows the authenticated farmer's records. Reassignment immediately changes server access, including on delayed offline writes. Audit the actual acting user and reason for privileged changes; never impersonate another role.

## Offline work and replay

[Operator field work](OFFLINE.md) uses database version 1 in IndexedDB per operator. The bookings and details stores hold assigned work without farmer phone numbers or bills. The queue uses an auto-increment sequence, a unique operation key and indexes for booking and state. Failed, invalid and conflict rows stay in the queue. Photos are blobs keyed by operation and indexed by booking. An offline edit requires confirmation. Replacement checks the operation key and state in one transaction, keeps its sequence, timestamp and parent, assigns a new key and updates its dependent. Upload claims use the same queue store and check the key atomically. An attempted submission stays immutable until definitively rejected. The metadata store records the last refresh, successful upload and rate limit.

1. One local transaction stores an action, any attachment and the previous operation key for this booking. A local start uses a negative booking ID. A local photo uses its negative queue sequence. These references never go to the API.
2. One Web Lock per account serializes the tabs. The next holder recovers interrupted sends with the persisted request, snapshot and key. Only the original account can send. Protected operations retain cookie, CSRF, role, assignment, meter, version and business checks.
3. One acknowledgement transaction updates the cached work, removes the acknowledged row and releases the next operation with the confirmed version. A start supplies the job ID. A photo supplies the attachment ID. The final acknowledgement clears the booking's local attachments. Server timestamps still govern the work and schedule. Diesel uses its existing filled_at field.
4. A definitive validation rejection can be corrected with a new key. A conflicting snapshot or lost access blocks that booking. Keep the original values and local submission for review on the operator device. Do not rebase onto another assignment. Current values may be unavailable after removal. Existing server disputes go to managers after the farmer submits them.
5. Offline data survives logout and app upgrades. Sign-in expiry locks the local view. Data cleared by the user, browser eviction or device loss cannot be recovered before upload. Farmer decisions can be queued in the farmer portal. Billing, collections and leave require a connection.

Farmers and mechanics use separate version 1 databases with a portal snapshot alongside the shared queue, metadata and blobs. Farmer decisions group by job ID and requests by negative field ID. Tickets group by ticket ID. The offline dashboard returns assigned open repairs, event history and inventory in one response. Local status changes project one event each. Photos leave event counts unchanged. The server locks the ticket, checks assignment, looks for a matching receipt and checks the snapshot before a new transition. Replaying a successful completion cannot deduct stock twice.

Repair images use deterministic R2 keys. Existing idempotency receipts hold the storage reference and content type. Retain these receipts as long as the photos are needed. There is no independent attachment table or automatic orphan cleanup. Local conflicts stay on the device until resolved. Managers only receive disputes accepted by the server.

## Missed-call ingestion (planned)

Verify the telephony provider's webhook signature and timestamp before processing. Accept only missed calls for the configured business number, validate/normalize the caller number and store the provider's event ID and occurrence time. Insert one `open` request with channel `missed_call` in a transaction; use the original call time for `received_at`. A duplicate event returns the original result without a second request. Reject changed payloads under the same event ID. Do not merge separate calls merely because the phone number matches. Failed transactions return a retryable error; monitor provider delivery failures and reconcile missed events using the provider's supported delivery history. Owner and Manager can view failures and retry ingestion or add a manual callback.

[API contract](API_CONTRACT.md) · [Summary](SUMMARY.md)

## Season and forecast rules

Reviewed 2026-12-27 against NCERT [Agriculture](https://ncert.nic.in/textbook/pdf/jess104.pdf) and [Crop Production and Management](https://ncert.nic.in/textbook/pdf/hesc101.pdf). Match whole normalized aliases only. Apply national guidance in configured districts. Rabi sowing is October–December and harvest April–June. Kharif sowing depends on monsoon onset, with June–September describing the general rainy season and September–October the harvest. Zaid is summer between seasons, with no specific operation dates supplied. No maturity prediction. Compute each current or upcoming window independently using India time, including year rollover.

Count NEW and CALLBACK requests linked by field only. Show completed bookings as history and exclude cancellations. The crop advice in the weather card uses the higher rain chance of today and tomorrow from the week's forecast. A probability of 50% or more selects wet-condition wording and suppresses service links. Below that threshold the farmer can review a seed drill request during sowing, a pump request between windows or a harvester request during harvest. Harvest wins if the windows overlap. The business must have the required in-use equipment and an active operator, or a pump outside repair. Scheduling still checks availability. The advice groups saved crops by the current calendar window (sowing, growing between windows, or harvest) in the profile district. Each group gets a conditional note about germination, root moisture or drying. These estimates do not establish actual planting dates or field conditions.

The weather card turns the weather codes of Open-Meteo into six pictures: clear, partly, cloudy, fog, rain and storm ([week.ts](../server/src/alerts/week.ts)). A day with rain in its code but a chance below 30% shows as cloudy. From 50% on the day is marked blue, and the first such day is named below the week.

The manager reminder combines matching fields by season for the current and following calendar months in India. A harvest window takes priority over overlapping monsoon dates and suggests a harvester. A sowing window suggests a tractor, rotavator and seed drill. Between sowing and harvest, suggest a water pump for possible irrigation. Skip unreviewed crops, unsupported districts, seasons without dates and fields outside the planning period.

## Government scheme rules

Each entry of [checked.ts](../server/src/schemes/checked.ts) has a key, a state (null for central), the last day it is known to be open, an official website and, when there is one, its Vikaspedia page. A scheme is shown while that day has not passed in India and its state is null or equals the state of the farmer's district, ignoring capitals. Unless a longer period was announced, the last day is the end of the budget year, 31 March 2027. PM-KISAN runs to 31 March 2031.

To add or renew a scheme, confirm it on an official source, set the date and `CHECKED_ON`, and give a new key its short text in [schemeNames.ts](../client/src/portal/farmer/schemeNames.ts) and a drawing in [schemeArt.tsx](../client/src/portal/farmer/schemeArt.tsx). The page skips a key without text.

From a portal page we keep the title, the date of the last update and up to 4 sections whose heading is about benefits, eligibility, documents or applying, each with up to 12 lines. All HTML is removed.

Checked on 2026-12-27 and left out: Samadhan Yojana (ended 28 February 2026) and Gopal Protsahan Yojana (no second source for this year). Missions a farmer cannot apply to are also left out.
