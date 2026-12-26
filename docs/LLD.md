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
| farmers | name, unique phone, village, district |
| fields | farmer_id, crop, input_area, unit, acres_per_unit, area_acres. Saves the factor used at entry. |
| equipment | unique code, meter_hours (last reading, null without an hour meter) |
| resources | kind, equipment_id or operator_id, never both. One resource per machine or operator. |
| bookings | field_id, service, requested_date, received_at, rate, basis, status, start_at, end_at. The farmer comes from the field. |
| slots | booking_id, resource_id, busy_from, busy_until (travel included), active |
| jobs | unique booking_id, equipment_id, status, version, meter_start, meter_end, idle_hours and idle_reason (as reported), approved_idle_hours (used for billing), actual_acres, note, photo_id, approval_basis, farmer_confirmed, dispute_reason, resolution_reason, and who and when for each step |
| job_photos | job_id, filename, content_type, content, uploaded_by |
| fuel_fills | equipment_id, optional job_id, litres, cost, filled_at, filled_by |
| operator_leaves | operator_id, from_date, to_date (both included), reason, status, decided_by, decided_at |
| idempotency_keys | user_id, route and key (primary key), request_hash, status, response. Kept, so late retries stay safe. |

The seed is the only writer of farmers, fields, equipment, resources, bookings and slots so far. Intake and dispatch will add their own columns, such as `group_id` on bookings.

Roles are `OWNER`, `MANAGER`, `OPERATOR`, `MECHANIC` and `FARMER`. All five use email and password. The demo farmer is a row in `users`. The link from a farmer record to an account is planned.

### Account rules

- Only farmers can create an account through the API. The server sets the role to `FARMER` and rejects unknown fields, including `role`. Owner, manager, operator and mechanic accounts already exist in the system, and no endpoint creates them.
- Hash passwords individually with Argon2id. New and temporary passwords through the API require 10–128 characters. Only the non-production seed allows 5–128 characters and sets `must_change_password` to false for new demo accounts.
- Each login creates a separate 12-hour session. Logout ends that session. A password change clears all sessions and issues a fresh one to the caller. Blocking staff, setting a temporary password or submitting a role update revokes all sessions for that user.
- A temporary password permits viewing the current account, changing the password and signing out. Other protected routes require a password change first.
- Only owners list and update staff. Farmers are excluded from the staff list and staff writes. Owners cannot block themselves, assign themselves a role or reset their own password through staff management. A transaction locks owner rows and requires at least one active owner after an update.
- Within a 15-minute window, five failed logins block further attempts for that email and IP pair. Fifty failures block the IP across emails. Registration allows 50 requests per IP in the same window. Counters are kept in Redis with a 15-minute expiry, not in PostgreSQL. If Redis is down, login and registration return 503 while existing sessions keep working.

See the [authentication walkthrough](AUTH.md) for the order of checks and error cases.

### Field work rules (built)

- An operator is assigned through an active slot on their resource. Every operator query filters on it, so reassignment ends access at once.
- A change locks the booking row first, then checks access, the idempotency key, the version and the status. Dispatch must lock the same row when it schedules or reassigns.
- The hour meter belongs to the tractor for rotavator and seed drill work, otherwise to the harvester or straw reaper. A start reading cannot be below the machine's last one. A machine runs one job at a time.
- A farmer's approval and a manager's dispute resolution both complete the booking and lock the measurements. A resolution stores its own idle hours next to the reported ones. It is never recorded as farmer consent. Database checks require a photo, readings and an approver on approved jobs.
- Photos are stored in PostgreSQL, so they are private and backed up with the job.
- Work hours come from finished jobs of the assigned operator: meter end − meter start, with lost hours shown separately. Pay waits for a confirmed wage and a decision on paid waiting and travel time.
- Leave cannot be approved while the operator has scheduled or running work on those days. Dispatch must check approved leave when it schedules.

### Planned

| Table | Key fields and constraints |
|---|---|
| farmers, added column | optional user_id for portal access |
| request | phone, channel, received_at, group_id, status, booking_id. Allow incomplete callbacks. |
| resources, added column | status |
| bookings, added column | group_id |
| slots, added constraint | No overlap of active slots for one resource. Calendar blocks. |
| invoice | unique job_id, farmer_id, quantity, rate, total, status. Balance = total less payments. |
| payment | invoice_id, amount, method, unique UPI reference, received_at |
| tool_loan | tool_id, farmer_id, due_date, returned_at, condition_out, condition_in, deposit, damage, refund |
| maintenance_ticket | equipment_id, meter_hours, next_service_hours, mechanic_id, parts, status |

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
