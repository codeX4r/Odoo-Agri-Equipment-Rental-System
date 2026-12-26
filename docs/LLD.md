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
| districts | state, name (unique together), acres_per_bigha (above 0), optional bigha_size_id. Empty when the owner typed a local factor. |
| farmers | optional unique user_id for portal access, name, unique phone (10 digits), village, district_id |
| fields | farmer_id, crop, input_area, unit, acres_per_unit, area_acres. The factor used is saved with the field. |
| equipment | unique code, meter_hours (last reading, null without an hour meter) |
| resources | kind, equipment_id or operator_id, never both. One resource per machine or operator. |
| bookings | field_id, service, requested_date, received_at, rate, basis, status, start_at, end_at. The farmer comes from the field. |
| slots | booking_id, resource_id, busy_from, busy_until (travel included), active |
| jobs | unique booking_id, equipment_id, status, version, meter_start, meter_end, idle_hours and idle_reason (as reported), approved_idle_hours (used for billing), actual_acres, note, photo_id, approval_basis, farmer_confirmed, dispute_reason, resolution_reason, and who and when for each step |
| job_photos | job_id, filename, content_type, unique storage_key (the photo's name in Cloudflare R2), uploaded_by |
| fuel_fills | equipment_id, optional job_id, litres, cost, filled_at, filled_by |
| operator_leaves | operator_id, from_date, to_date (both included), reason, status, decided_by, decided_at |
| idempotency_keys | user_id, route and key (primary key), request_hash, status, response. Kept, so late retries stay safe. |

The seed is the only writer of equipment, resources, bookings and slots so far. Dispatch will add its own columns, such as `group_id` on bookings.

Roles are `OWNER`, `MANAGER`, `OPERATOR`, `MECHANIC` and `FARMER`. All five use email and password. A farmer can have an account in `users`, a rental record in `farmers`, or both linked by `user_id`.

### Workshop rules

- `service_plans` uses an uppercase machine code as its key and is not linked to `equipment` yet, so both keep their own meter reading. Meters cannot decrease. Remaining hours below zero are overdue, 0 through 50 are due soon.
- `maintenance_tickets` snapshots the opening meter. A partial unique index allows one unfinished ticket per machine. Breakdowns start at `reported`, service at `in_repair`. Reported or waiting tickets enter repair. Repairs can enter `waiting_for_part` or finish as `fixed`. Each transition appends a timestamp and the signed-in mechanic to `maintenance_events`.
- Closing requires every requested part and, for service, a new threshold above the meter. Conditional updates protect status and stock. Deduct `spare_parts` in ID order, snapshot quantities and INR unit prices in `part_usage` and store the total on the ticket. A failure rolls back the entire write.
- `mechanic_requests` stores the submitted JSON and response under the mechanic, route and idempotency key in that same transaction.

### Account rules

- Only farmers can create an account through the API. The server sets the role to `FARMER` and rejects unknown fields, including `role`. Owner, manager, operator and mechanic accounts already exist in the system, and no endpoint creates them.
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
- A change locks the booking row first, then checks access, the idempotency key, the version and the status. Dispatch must lock the same row when it schedules or reassigns.
- The hour meter belongs to the tractor for rotavator and seed drill work, otherwise to the harvester or straw reaper. A start reading cannot be below the machine's last one. A machine runs one job at a time.
- A farmer's approval and a manager's dispute resolution both complete the booking and lock the measurements. A resolution stores its own idle hours next to the reported ones. It is never recorded as farmer consent. Database checks require a photo, readings and an approver on approved jobs.
- Photos are JPEG or PNG up to 5 MB, saved in Cloudflare R2 under random names. The API checks access and then sends the photo itself, and never shows its R2 address. The bucket is public, so anyone who learned an address could open that photo. If saving the job fails after an upload, the unused photo stays in the bucket.
- Work hours come from finished jobs of the assigned operator: meter end − meter start, with lost hours shown separately. Pay waits for a confirmed wage and a decision on paid waiting and travel time.
- Leave cannot be approved while the operator has scheduled or running work on those days. Dispatch must check approved leave when it schedules.

### Planned

| Table | Key fields and constraints |
|---|---|
| request | phone, channel, received_at, group_id, status, booking_id. Allow incomplete callbacks. |
| resources, added column | status |
| bookings, added column | group_id |
| slots, added constraint | No overlap of active slots for one resource. Calendar blocks. |
| invoice | unique job_id, farmer_id, quantity, rate, total, status. Balance = total less payments. |
| payment | invoice_id, amount, method, unique UPI reference, received_at |
| tool_loan | tool_id, farmer_id, due_date, returned_at, condition_out, condition_in, deposit, damage, refund |

## State transitions

```text
Request   open -> converted | closed
Booking   queued -> scheduled -> in_progress -> completed
          scheduled -> queued (rain or breakdown)
          queued or scheduled -> cancelled
Job       running -> awaiting_approval -> approved -> invoiced
          awaiting_approval -> disputed -> approved (manager or owner)
Leave     pending -> approved | rejected
Invoice   posted -> partially_paid -> paid  (full payment may skip partial)
```

The leave steps, and the job steps up to approved, are built. The booking steps from scheduled to completed happen through the job.

## Scheduling transaction (planned)

1. Order eligible requests by original receipt time, then ID. Preserve this order on reschedule. Record reasons for exceptions.
2. Resolve the service bundle. Seed drilling needs a tractor, drill and operator. Check leave, service blocks and travel to and from adjacent jobs.
3. Lock resource rows in ascending ID order. Recheck availability. Use half-open UTC intervals so adjacent slots can meet.
4. Enforce a PostgreSQL exclusion constraint on active slots using equal resource IDs and overlapping time ranges with GiST and `btree_gist`. Insert all slots, snapshot the agreed rate and queue confirmation in one transaction.
5. On conflict roll back the entire change and return HTTP 409. A failed replacement preserves the old schedule. Explicit rain requeue releases it.

## Work and billing rules

- Convert bigha using the configured district factor. Reject unknown factors. Use decimal quantities and round invoice lines to paise.
- Require nondecreasing meter readings, a photo, and farmer confirmation or a manager or owner resolution of a dispute. Mark the booking complete on approval. A second invoice for the job is blocked.
- Hourly quantity = meter end − meter start − approved idle hours. Reject idle time outside the meter difference. Acreage jobs use verified acres.
- Seed drill example — 3 × ₹900 = ₹2,700. A ₹1,000 receipt reduces the invoice balance to ₹1,700. Credit is an outstanding balance.
- Tool late days = max(0, local return date − due date). Charge separately. Refund = max(0, deposit − damage). Record excess damage separately.
- Count income once per invoice line. For bundles, assign revenue to the primary machine by default. Utilization = working hours divided by available hours. Show unavailable when the denominator is zero.

[API contract](API_CONTRACT.md) · [Summary](SUMMARY.md)
