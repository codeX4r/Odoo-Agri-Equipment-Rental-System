# API contract | v1 draft

Proposed custom Odoo REST endpoints for the [MVP](PRD.md). Paths are relative to `/api/v1`. All examples use JSON over HTTPS.

## Conventions

- Use an authenticated Odoo session cookie. Send `X-CSRF-Token` on writes. The telephony webhook instead uses provider signature authentication. Enforce the [role hierarchy](PRD.md#role-permissions) on every route and related attachment.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each POST. Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.
- Job responses include `version`. Send `If-Match` with the latest job version for photo uploads, finish, dispute, approval and resolution; missing versions return 422 and stale versions return 409. Replay checks happen before version checks for a previously successful idempotency key. Keep offline job replay results for the job's lifetime. Clients queue dependent writes, retain photo data and keys, and retry automatically after reconnection or app resume. All replayed actions undergo current authorization checks.

## Endpoint permissions

Owner can use every business endpoint. Manager can use every operational endpoint below, including work recording, farmer approval and dispute resolution, under their own identity. Owner-only user/role administration, standard rates/district configuration, business-wide financial reporting, payroll administration, loans and subsidies remain excluded from Manager access.

| Endpoints | Other allowed roles |
|---|---|
| Farmer lookup/creation, field creation, requests, resources, availability, booking creation/schedule/requeue/cancel, invoices and payments | None in P0; Owner and Manager only |
| GET /bookings | Operator: assigned bookings only; ignoring or changing `operator_id` never expands access |
| GET /bookings/{id}/work | Operator: assigned booking and its job only, including required field details, farmer contact, private photo references and current version for offline work |
| Job start, photo upload and finish | Operator: assigned jobs only |
| Job dispute and approval | Operator: assigned jobs only, capturing the farmer's actual response on the operator phone; Owner/Manager may also record that response |
| Job dispute resolution and invoice creation | None; Owner and Manager only |
| POST /integrations/telephony/missed-calls | Configured telephony provider only; not a staff session route |

P1 mechanic actions apply only to assigned tickets and necessary supporting records. Owner/Manager assign tickets and may manage all tickets. P2 farmer self-service actions apply only to the authenticated farmer's own records. These future endpoint paths are not defined in v1; they must follow the same hierarchy.

## MVP endpoints

Fields are required unless marked with `?`. GET fields are query parameters. Braces in paths identify record IDs.

| Method and path | Input | Result |
|---|---|---|
| GET /farmers | phone? | Matching farmers |
| POST /farmers | name, phone, village, district | Farmer |
| POST /farmers/{id}/fields | crop, input_area, unit (acre or bigha) | Field with area_acres |
| POST /requests | phone, channel, received_at, group_id? | Open callback or request |
| POST /resources | kind, equipment_id? or operator_id? | Resource linked to one existing Odoo record |
| GET /availability | service, field_id, start_at, end_at | Eligible resource IDs by kind, including travel constraints |
| POST /bookings | request_id, field_id, service, requested_date, agreed_rate? | Queued booking with rate and basis |
| GET /bookings | date?, status?, operator_id? | Bookings in queue order with assigned resources |
| GET /bookings/{id}/work | None | Booking, supporting work details, existing job if any, version and authorized photo references for offline caching |
| POST /bookings/{id}/schedule | start_at, end_at, resource_ids | Scheduled booking and Hindi confirmation text. Replaces any prior schedule atomically. |
| POST /bookings/{id}/requeue | reason | Queued booking with released slots |
| POST /bookings/{id}/cancel | reason | Cancelled booking |
| POST /bookings/{id}/jobs | meter_start | Running job |
| POST /jobs/{id}/photos | filename, content_base64 | Private JPEG or PNG attachment ID |
| POST /jobs/{id}/finish | meter_end, idle_hours, actual_acres, photo_id | Job awaiting approval |
| POST /jobs/{id}/approve | farmer_confirmed (true) | Approved job with server timestamp |
| POST /jobs/{id}/dispute | reason | Disputed job, blocked from billing |
| POST /jobs/{id}/resolve-dispute | idle_hours, reason | Approved job with approval_basis=dispute_resolution and actual approver; farmer_confirmed is not fabricated |
| POST /jobs/{id}/invoice | Empty JSON object | Posted invoice with lines, total and balance |
| GET /invoices | farmer_id?, unpaid? | Invoices and balances |
| POST /invoices/{id}/payments | amount, method (cash or upi), reference? | Receipt and updated balance. UPI requires a unique reference. |

Channels are `call`, `missed_call`, `whatsapp` and `manual`. Field services are `rotavator`, `seed_drill`, `harvester` and `straw_reaper`. The server selects the billing basis and default rate. Only managers and owners can record a group rate override.

`approve` requires an awaiting-approval job and actual farmer confirmation; it records the authenticated actor and `approval_basis=farmer`. `dispute` moves an awaiting-approval job to disputed. `resolve-dispute` requires a disputed job, valid final idle hours and a nonempty reason. Only Manager or Owner may resolve it. Both approval routes lock billing measurements; an offline local approval is not billable until accepted by the server.

## Telephony integration · required P0

**POST /integrations/telephony/missed-calls** accepts `provider_event_id`, `business_number`, `caller_number` and `occurred_at` (timestamp with offset), authenticated by the selected provider's signature and freshness checks. An adapter maps the provider's documented event payload to these fields and validates that it represents a missed call. No Odoo session or browser CSRF token is used for this webhook. Provider-specific header names and payload mapping will be documented once the provider is selected.

Return 201 with `{"request_id":62,"status":"open"}` after committing a new missed-call request. A verified duplicate provider/event ID returns 200 with the same request ID. Reject invalid signatures with 401, a wrong destination number with 403, invalid fields with 422 and changed data under an existing event ID with 409. Return 503 for temporary ingestion failures so the provider can retry. Monitor delivery failures and reconcile using provider history; manual callbacks remain available during outages.

## Seed drill example

**POST /bookings/42/schedule** reserves tractor 8, drill 14 and operator resource 23.

```json
{
  "start_at": "2027-06-15T06:00:00+05:30",
  "end_at": "2027-06-15T09:00:00+05:30",
  "resource_ids": [8, 14, 23]
}
```

**200 OK**

```json
{
  "id": 42,
  "status": "scheduled",
  "start_at": "2027-06-15T06:00:00+05:30",
  "end_at": "2027-06-15T09:00:00+05:30",
  "resource_ids": [8, 14, 23],
  "confirmation_hi": "सीड ड्रिल की बुकिंग 15 जून को सुबह 6 बजे के लिए पक्की है। दर ₹900 प्रति एकड़ है।"
}
```

After approval of 3 acres at ₹900 per acre, **POST /jobs/56/invoice** with `{}` returns **201 Created**.

```json
{
  "id": 71,
  "job_id": 56,
  "lines": [{"service":"seed_drill","basis":"acre","quantity":"3.00","rate":"900.00"}],
  "total": "2700.00",
  "balance": "2700.00"
}
```

**POST /invoices/71/payments** with `{"amount":"1000.00","method":"upi","reference":"DEMO-71"}` returns **201 Created**.

```json
{"id":91,"invoice_id":71,"amount":"1000.00","balance":"1700.00","status":"partially_paid"}
```

## Errors

Use 400 for malformed JSON, 401 for missing sessions, 403 for denied actions, 404 for missing or record-rule-hidden records, 409 for scheduling, stale-version or state conflicts and 422 for invalid values such as overpayment. Offline clients retain pending data on these errors; 401 pauses sync for sign-in and 409 requires review without overwriting server data.

**409 Conflict** leaves the existing schedule unchanged.

```json
{"error":{"code":"RESOURCE_BUSY","message":"Tractor 8 is already reserved.","resource_ids":[8]}}
```

Tool loans, maintenance, reporting and automated messages are later releases and have no v1 endpoints yet.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)
