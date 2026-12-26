# Low-level design

## Seed drill booking example

![A booking reserves all three resources together or stays queued. Approved work leads to an invoice and payment.](diagrams/lld.svg)

[Open the full-size booking diagram](diagrams/lld.svg)

Proposed Odoo models for the [architecture](HLD.md). Each row has an internal ID. Foreign keys below use the suffix `_id`.

## Data model

| Model | Key fields and constraints |
|---|---|
| res.partner extension | farmer flag, name, phone, village, district |
| agri.field | farmer_id, crop, input_area, unit, acres_per_unit, area_acres. Save the factor used at entry. |
| agri.request | phone, channel, received_at, group_id, status, booking_id, provider, provider_event_id. Allow incomplete callbacks; unique provider/event ID when present. |
| agri.resource | kind, equipment_id or operator_id, status. One resource per physical asset or operator. |
| agri.booking | field_id, service, requested_date, received_at, group_id, rate, basis, status. Derive farmer from field. |
| agri.slot | booking_id, resource_id, busy_from, busy_until, active. Include travel and calendar blocks. |
| agri.job | unique booking_id, meter_start, meter_end, idle_hours, actual_acres, photo_id, approved_at, approved_by, approval_basis (farmer or dispute_resolution), farmer_confirmed, resolution_reason, version, status |
| agri.fuel | job_id, equipment_id, litres, cost, filled_at |
| account.move extension | unique job_id on rental invoices. Use standard Odoo payment reconciliation for balances. |
| agri.tool.loan | tool_id, farmer_id, due_date, returned_at, condition_out, condition_in, deposit, damage, refund |
| maintenance.request extension | equipment_id, meter_hours, next_service_hours, mechanic_id, parts, status |

## State transitions

```text
Request   open -> converted | closed
Booking   queued -> scheduled -> in_progress -> completed
          scheduled -> queued (rain or breakdown)
          queued or scheduled -> cancelled
Job       running -> awaiting_approval -> approved -> invoiced
          awaiting_approval -> disputed -> approved (Manager/Owner resolution)
Invoice   posted -> partially_paid -> paid  (full payment may skip partial)
```

## Scheduling transaction

1. Order eligible requests by original receipt time, then ID. Preserve this order on reschedule. Record reasons for exceptions.
2. Resolve the service bundle. Seed drilling needs a tractor, drill and operator. Check leave, service blocks and travel to and from adjacent jobs.
3. Lock resource rows in ascending ID order. Recheck availability. Use half-open UTC intervals so adjacent slots can meet.
4. Enforce a PostgreSQL exclusion constraint on active slots using equal resource IDs and overlapping time ranges with GiST and `btree_gist`. Insert all slots, snapshot the agreed rate and queue confirmation in one transaction.
5. On conflict roll back the entire change and return HTTP 409. A failed replacement preserves the old schedule. Explicit rain requeue releases it.

## Work and billing rules

- Convert bigha using the configured district factor. Reject unknown factors. Use decimal quantities and round invoice lines to paise.
- Require nondecreasing meter readings and a completion photo. Approval requires farmer confirmation or Manager/Owner resolution of a disputed job. Resolution records final idle hours, actual actor, reason and server timestamp; it never fabricates farmer consent. Mark the booking complete on approval. A second invoice for the job is blocked.
- Hourly quantity = meter end − meter start − approved idle hours. Reject idle time outside the meter difference. Acreage jobs use verified acres.
- Seed drill example — 3 × ₹900 = ₹2,700. A ₹1,000 receipt reduces the invoice balance to ₹1,700. Credit is an outstanding balance.
- Tool late days = max(0, local return date − due date). Charge separately. Refund = max(0, deposit − damage). Record excess damage separately.
- Count income once per invoice line. For bundles, assign revenue to the primary machine by default. Utilization = working hours divided by available hours. Show unavailable when the denominator is zero.

## Access rules

Apply the [PRD permission hierarchy](PRD.md#role-permissions) in shared server methods and Odoo record rules. Owner has all actions. Manager inherits every operational action, including ticket assignment, work recording and approvals, but cannot use Owner-only administration. Operator access follows the job's currently assigned operator. Mechanic ticket access requires `mechanic_id` to match the signed-in mechanic; related machine history and parts access is limited to supporting assigned tickets. Lists, counts, search, attachments and exports must not reveal other tickets. Farmer access follows the authenticated farmer's records. Reassignment immediately changes server access, including on delayed offline writes. Audit the actual acting user and reason for privileged changes; never impersonate another role.

## Offline work and replay

- Cache only assigned work and required supporting records in user-scoped IndexedDB. A service worker caches the app shell. Persist actions and photo blobs before showing a local-save confirmation; report quota/storage failures without claiming success.
- Queue start, photo upload, finish and approval evidence in dependency order. Use local references until server IDs arrive. Each queued POST keeps its original idempotency key and payload through retries. Persist replay results on the server for the lifetime of the job so delayed retries cannot duplicate work.
- Automatically retry on network return and app resume; retry in the background where supported. Do not promise uploads while the browser is closed on platforms that prevent it. Remove pending actions only after server acknowledgement; show unsynced counts and failures.
- Use a server job `version` and reject stale mutations with 409. Fetch the latest version after each successful action. Recheck authorization, current assignment, readings, photos and state on replay. Preserve conflicting work for Manager review; approved/invoiced data cannot be silently changed. Expired sessions require sign-in before retry.
- Offline farmer evidence remains pending until server validation. Billing is server-only and waits for accepted approval or dispute resolution. Do not clear unsynced work on logout or expose it to another account; retain it behind the originating user's sign-in and warn before any explicit deletion. Browser storage loss or device loss cannot be recovered before synchronization.

## Missed-call ingestion

Verify the telephony provider's webhook signature and timestamp before processing. Accept only missed calls for the configured business number, validate/normalize the caller number and store the provider's event ID and occurrence time. Insert one `open` request with channel `missed_call` in a transaction; use the original call time for `received_at`. A duplicate event returns the original result without a second request. Reject changed payloads under the same event ID. Do not merge separate calls merely because the phone number matches. Failed transactions return a retryable error; monitor provider delivery failures and reconcile missed events using the provider's supported delivery history. Owner and Manager can view failures and retry ingestion or add a manual callback.

[API contract](API_CONTRACT.md) · [Summary](SUMMARY.md)
