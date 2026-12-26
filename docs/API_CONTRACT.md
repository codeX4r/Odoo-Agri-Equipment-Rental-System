# API contract | v1 draft

REST endpoints for the [MVP](PRD.md). **Accounts, districts, farmers, fields, the mechanic workshop, operator field work, diesel logs, work hours and operator leave are built. All other endpoints are planned.** Every endpoint starts with `/api/v1`, and the paths below leave it out. For example, `GET /bookings` is `GET /api/v1/bookings`. Adding fields or endpoints stays in v1. A breaking change goes in `/api/v2`. `GET /health` needs no sign-in and returns 200, or 503 when the database or Redis is not reachable. All examples use JSON over HTTPS.

## Conventions

- Sign in to get a session cookie. Send it on protected requests. For authenticated writes, including logout, also send the current `csrf_token` as `X-CSRF-Token`. Login and farmer registration need neither. Planned dispatch and billing are for managers and owners. Operators access only their assigned jobs and related bookings.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each business POST (built for operator and mechanic endpoints, unused by accounts and farmers). Use 1 to 200 visible ASCII characters, or 1 to 120 for mechanics. Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.
- Job responses include `version`. Send `If-Match` with the latest job version for photo uploads, finish, dispute, approval and resolution; missing versions return 422 and stale versions return 409. Replay checks happen before version checks for a previously successful idempotency key. Keep offline job replay results for the job's lifetime. Clients queue dependent writes, retain photo data and keys, and retry automatically after reconnection or app resume. All replayed actions undergo current authorization checks.

## Endpoint permissions

These are the agreed permissions. Endpoints marked as built below say what the code allows today.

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

P1 mechanic actions apply only to assigned tickets and necessary supporting records. Owner/Manager assign tickets and may manage all tickets. P2 farmer self-service actions apply only to the authenticated farmer's own records. Farmers can already manage their own profile and fields. The built workshop does not follow this yet: every mechanic sees the whole shared queue, tickets have no assigned mechanic, and Owner and Manager get 403.

## Account endpoints (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| POST /auth/register | Public, farmers only | name, email, password, phone? | Farmer account (201). Does not sign in. |
| POST /auth/login | Public | email, password (strings) | user, csrf_token and 12-hour session cookie |
| GET /auth/me | Signed in | None | user, csrf_token |
| POST /auth/logout | Signed in | None | 204, current session ends |
| POST /auth/password | Signed in | current_password, new_password | user, new csrf_token. Signs out other devices. |
| GET /users | Owner | type? (`staff` or `farmer`), search?, cursor?, limit? | All staff without paging. `type=farmer` returns farmer accounts in pages. `search` (name or email) applies to farmers only. |
| PATCH /users/{id} | Owner | name?, role?, active?, temporary_password? | Updated user |

All five roles can use login, `/auth/me`, logout and password change. The server reads the role from the account. The `/users` routes change existing accounts. There is no endpoint that creates staff, and `POST /users` returns 404 for an owner. The owner can rename, block or reset a farmer, but giving a farmer a role returns 409 `FARMER_ACCOUNT`. Assigning the `farmer` role to staff returns 422.

The [demo accounts](../server/README.md) include `farmer@dharti.example`. There is no phone login, SMS verification or email verification. Email is trimmed and lowercased. Login accepts a password string of 1–128 characters. New and temporary passwords require 10–128 characters. A temporary password allows only the `/auth` routes until changed.

### Farmer registration

Send `POST /auth/register` with:

```json
{"name":"Demo Farmer Two","email":"farmer2@dharti.example","password":"demo-pass-123"}
```

The server always saves the role as `farmer`. Any extra field, including `role`, returns 422, even when an owner is signed in. The response is **201 Created** with the account, no cookie and no `csrf_token`. The farmer then signs in through `/auth/login`. The ID is illustrative.

```json
{"id":18,"name":"Demo Farmer Two","phone":null,"email":"farmer2@dharti.example","role":"farmer","active":true,"must_change_password":false}
```

### Login

For example, send `POST /auth/login` with `{"email":"farmer@dharti.example","password":"..."}`. Replace the password with the demo password as a string. A successful response returns **200 OK** and sets the cookie. The ID and abbreviated token below are illustrative.

```json
{
  "user": {"id":17,"name":"Demo Farmer","phone":null,"email":"farmer@dharti.example","role":"farmer","active":true,"must_change_password":false},
  "csrf_token": "3f0c..."
}
```

| Code | Status | Meaning |
|---|---|---|
| BAD_JSON | 400 | Malformed JSON |
| WRONG_LOGIN | 401 | Unknown email, wrong password and blocked account receive the same response |
| NOT_SIGNED_IN | 401 | No session, or it has ended |
| BAD_CSRF_TOKEN | 403 | Missing or wrong `X-CSRF-Token` |
| PASSWORD_CHANGE_REQUIRED | 403 | Temporary password still in use |
| NOT_ALLOWED | 403 | The role cannot do this |
| NOT_FOUND | 404 | No matching staff account or route |
| ALREADY_EXISTS | 409 | Phone, email or district name already in use |
| FARMER_ACCOUNT | 409 | A farmer account cannot be given a staff role |
| OWN_ACCOUNT, LAST_OWNER | 409 | The change could leave no working owner |
| TOO_LARGE | 413 | JSON body exceeds 100 KB |
| INVALID_INPUT | 422 | See `fields` in the error |
| WRONG_PASSWORD, SAME_PASSWORD | 422 | Password change refused |
| TOO_MANY_ATTEMPTS | 429 | A 15-minute window allows five failures per email and IP pair, or 50 per IP across emails. Registration allows 50 requests per IP, including successful ones. |
| SERVER_ERROR | 500 | Unexpected server error |
| SERVICE_UNAVAILABLE | 503 | Login and registration are paused because Redis is not reachable |

See [how authentication works](AUTH.md) for a request walkthrough, check order and session changes.

## Farmer endpoints (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| GET /bigha-sizes | Signed in | state?, bigha? | Researched sizes by state and area with acres_per_bigha, reliability and source_url. `bigha=12` adds `acres` for 12 bigha to each row. |
| GET /districts | Signed in | None | `{"items":[]}` with state, acres_per_bigha and bigha_size_id |
| POST /districts | Owner | state, name, and either bigha_size_id or acres_per_bigha | District (201) |
| PATCH /districts/{id} | Owner | Either bigha_size_id or acres_per_bigha | District. Saved fields do not change. |
| GET /farmers | Owner, manager | search? (name, village or phone), cursor?, limit? | Farmers with field_count and total_acres |
| POST /farmers | Owner, manager | name, phone, village, district_id | Farmer (201) |
| GET /farmers/{id} | Owner, manager | None | Farmer with fields |
| PATCH /farmers/{id} | Owner, manager | name?, phone?, village?, district_id? | Farmer |
| POST /farmers/{id}/fields | Owner, manager | crop, input_area, unit (`bigha` or `acre`) | Field with area_acres (201) |
| PATCH /farmers/{id}/fields/{fieldId} | Owner, manager | crop?, input_area?, unit? | Field |
| POST /farmers/{id}/account | Owner, manager | email of a farmer account | Farmer linked to that account (200) |
| GET /me/farmer | Farmer | None | Own farmer record with fields |
| POST /me/farmer | Farmer | phone, village, district_id | Own farmer record (201). The name comes from the account. |
| PATCH /me/farmer | Farmer | name?, village?, district_id? | Own farmer record |
| POST /me/farmer/fields | Farmer | crop, input_area, unit | Field (201) |
| PATCH /me/farmer/fields/{fieldId} | Farmer | crop?, input_area?, unit? | Field |

Example: **POST /me/farmer/fields** with `{"crop":"Soybean","input_area":"4.8","unit":"bigha"}` for a farmer in Indore (factor 0.625, see [bigha sizes](BIGHA.md)) returns **201 Created**. The ID is illustrative.

```json
{"id":1,"crop":"Soybean","input_area":"4.8","unit":"bigha","acres_per_unit":"0.625","area_acres":"3.00"}
```

| Code | Status | Meaning |
|---|---|---|
| PROFILE_MISSING | 404 | The farmer has an account but no farmer record yet |
| PROFILE_EXISTS | 409 | The farmer already has a record |
| PHONE_KNOWN | 409 | The phone belongs to an existing record. Staff must link the account. |
| ALREADY_LINKED | 409 | The record or the account is already linked |
| UNKNOWN_DISTRICT | 422 | No district has this ID |
| UNKNOWN_BIGHA_SIZE | 422 | No researched size has this ID |
| AREA_TOO_SMALL | 422 | The area rounds to 0.00 acre |

A duplicate phone, or a duplicate district name in the same state, returns `ALREADY_EXISTS`.

## Mechanic endpoints (built)

Prefix all paths below with `/api/v1/mechanic`. Only signed-in mechanics with a permanent password can access the shared workshop. POST requires both `X-CSRF-Token` and `Idempotency-Key` (1–120 characters). Retry with the same JSON field order. Use decimal strings for hours and INR, integers for stock counts. Lists other than tickets return the full set.

| Method and path | Input or result |
|---|---|
| GET /dashboard | Open tickets with breakdowns first, broken_down, overdue, due_soon, next five service readings, to_buy and purchase_total |
| POST /service-plans | 201 · `{"machine_code":"HV-02","machine_type":"Harvester","meter_hours":"1080","next_service_hours":"1000","before_season":"Wheat, March"}`. Season is optional. |
| POST /service-plans/{code}/meter | `{"meter_hours":"1090.5"}` |
| GET /service-plans | Ascending hours_left with due values `overdue`, `due_soon` or `ok` |
| POST /parts | 201 · `{"name":"Belt","fits":"HV-02","stock":0,"minimum":2,"unit_price":"1250.50"}` |
| POST /parts/{id}/receive | `{"quantity":2}` with optional new `unit_price` |
| GET /parts | Inventory with status, to_buy and purchase_cost |
| POST /tickets | 201 · `{"machine_code":"HV-02","kind":"breakdown","issue":"Belt snapped","location":"Field 5"}`. Location is optional. Use `service` to start service immediately. |
| GET /tickets | Newest first. Optional machine_code, status, cursor and limit. |
| GET /tickets/{id} | Ticket with current service plan, parts and chronological events |
| POST /tickets/{id}/status | Submit one transition below. Returns the updated ticket. |
| GET /history/{code} | Completed work, parts, total parts_cost, current plan and latest completed service. Optional ISO timestamps `from` inclusive and `until` exclusive filter completed work and its total. |

Start or resume with `{"status":"in_repair"}`. Pause with `{"status":"waiting_for_part","needed_part_id":1}`. Both accept an optional ISO timestamp `ready_at`. Resume before closing. Include every requested part once. A service requires `next_service_hours`, which is optional for breakdowns.

```json
{"status":"fixed","work_done":"Replaced belt","hours_spent":"2.5","parts":[{"part_id":1,"quantity":1}],"next_service_hours":"1300"}
```

Missing session returns 401, role or CSRF denial 403, missing records 404 and invalid bodies or missing keys 422. Duplicate plans, duplicate parts, a second open ticket, a lower meter, invalid transitions and unavailable parts return 409. A failed close leaves the ticket, stock and service plan unchanged.

## Operator endpoints (built)

Owners and managers can use all of these for every record. Operators can use the ones marked **Operator**, only for bookings they are assigned to now. Another operator's booking, job or photo returns 404. Mechanics and farmers get 403.

| Method and path | Operator | Input | Result |
|---|---|---|---|
| GET /bookings | Yes | date?, status?, operator_id?, cursor?, limit? | Bookings in order of original receipt, with farmer, field and resources. `date` matches the start day in India, or the requested date while unscheduled. An operator's filters only narrow their own list. |
| GET /bookings/{id}/work | Yes | None | `{"booking":{...},"job":null}` or the job with its version and photo list, for offline use |
| POST /bookings/{id}/jobs | Yes | meter_start | Running job, version 1. The booking becomes `in_progress`. |
| POST /jobs/{id}/photos | Yes | filename, content_base64 | Photo ID and new job version. JPEG or PNG up to 5 MB, 10 per job, only while running. |
| GET /jobs/{id}/photos/{photo_id} | Yes | None | The image. Load it with `fetch` and credentials. |
| POST /jobs/{id}/finish | Yes | meter_end, idle_hours, actual_acres, photo_id, idle_reason?, note? | Job awaiting approval. `idle_reason` is required when `idle_hours` is above 0. |
| POST /jobs/{id}/approve | Yes | farmer_confirmed (true) | Approved job. The booking becomes `completed`. |
| POST /jobs/{id}/dispute | Yes | reason | Disputed job, blocked from billing |
| POST /jobs/{id}/resolve-dispute | No | idle_hours, reason | Approved job with `approval_basis` `dispute_resolution`. `farmer_confirmed` stays false. |
| GET /leave | Yes | status?, operator_id?, cursor?, limit? | Leave requests, newest first, with `operator_id` and the `operator` name. Operators see only their own. |
| POST /leave | Yes | from_date, to_date, reason, operator_id? | Pending request. Both days are included. Owners and managers must send `operator_id`. For an operator it is ignored. |
| POST /leave/{id}/approve | No | None | Approved leave, refused while the operator has booked work on those days |
| POST /leave/{id}/reject | No | None | Rejected leave |
| GET /fuel | Yes | equipment_id?, job_id?, cursor?, limit? | Diesel fills, newest first. Operators see only fills they recorded. |
| POST /fuel | Yes | job_id or equipment_id, litres, cost, filled_at? | Diesel fill. A job fill goes to the job's machine. Without a job, `job_id` is null and an operator can only name a machine they are booked to use. `filled_at` defaults to now. |
| GET /hours | Yes | from?, to?, operator_id? | Meter hours and lost hours of finished jobs, with totals. Defaults to the month so far, up to 92 days. Owners and managers must send `operator_id`. Pay is not included. |

Every POST needs `X-CSRF-Token` and `Idempotency-Key`. Photo upload, finish, approve, dispute and resolve-dispute also need `If-Match` with the job's latest `version`, for example `If-Match: "2"`. Each of them raises the version by 1, and the response carries the new one. Checks run in this order: current access, repeated key, version, job status and values. A retry of a successful request therefore works after the version has moved on, but not after the work is reassigned. A failed request does not use up its key.

Readings, hours, acres and money are strings with at most 2 decimals. Built endpoints return timestamps in UTC. `leave_at` is the time to leave the yard. `billing` is null until the job is finished, a proposal while it awaits approval or is disputed, and final once approved.

**POST /jobs/56/finish** with `If-Match: "2"`:

```json
{"meter_end":"3107.8","idle_hours":"0","actual_acres":"3.00","photo_id":12,"note":"Two rows near the well left out"}
```

**200 OK**, shortened:

```json
{
  "id": 56,
  "booking_id": 42,
  "status": "awaiting_approval",
  "version": 3,
  "meter_start": "3105.00",
  "meter_end": "3107.80",
  "idle_hours": "0.00",
  "actual_acres": "3.00",
  "photo_id": 12,
  "farmer_confirmed": false,
  "billing": {"basis":"acre","quantity":"3.00","rate":"900.00","amount":"2700.00"}
}
```

| Code | Status | Meaning |
|---|---|---|
| WRONG_STATUS | 409 | The booking, job or leave request is not at this step. `status` holds the current one. |
| STALE_VERSION | 409 | The job changed. `version` holds the latest. |
| IDEMPOTENCY_KEY_REUSED | 409 | Same key with different data |
| MACHINE_IN_USE | 409 | The machine is still running another job |
| NO_MACHINE | 409 | No machine with an hour meter is assigned |
| TOO_MANY_PHOTOS | 409 | The job already has 10 photos |
| LEAVE_OVERLAP | 409 | Pending or approved leave covers some of these days. `leave_id` names it. |
| OPERATOR_BOOKED | 409 | The operator has work on the leave days. `booking_ids` lists it. |
| TOO_LARGE | 413 | The photo is over 5 MB |
| IDEMPOTENCY_KEY_REQUIRED, VERSION_REQUIRED | 422 | A required header is missing or malformed |
| METER_TOO_LOW | 422 | Below the previous reading in `last_reading` |
| IDLE_TOO_LONG, ACRES_REQUIRED, PHOTO_NOT_FOUND, BAD_PHOTO | 422 | Time lost exceeds the meter hours, acre-based work has no acres, the photo is not on this job, or the file is not a JPEG or PNG |
| STORAGE_UNAVAILABLE | 503 | Photo storage is not set up or not answering. Nothing was saved. Send the same request again. |
| PAST_DATE, FUTURE_TIME, BAD_PERIOD, OPERATOR_REQUIRED | 422 | Leave starts before today, diesel was filled in the future, the period is not 1 to 92 days, or no operator was named |

Bookings can only come from the [demo seed](../server/README.md#demo-accounts) until dispatch is built.

## Planned MVP endpoints

Fields are required unless marked with `?`. GET fields are query parameters. Braces in paths identify record IDs.

| Method and path | Input | Result |
|---|---|---|
| POST /requests | phone, channel, received_at, group_id? | Open callback or request |
| POST /resources | kind, equipment_id? or operator_id? | Resource linked to one existing equipment or operator record |
| GET /availability | service, field_id, start_at, end_at | Eligible resource IDs by kind, including travel constraints |
| POST /bookings | request_id, field_id, service, requested_date, agreed_rate? | Queued booking with rate and basis |
| POST /bookings/{id}/schedule | start_at, end_at, resource_ids | Scheduled booking and Hindi confirmation text. Replaces any prior schedule atomically. |
| POST /bookings/{id}/requeue | reason | Queued booking with released slots |
| POST /bookings/{id}/cancel | reason | Cancelled booking |
| POST /jobs/{id}/invoice | Empty JSON object | Posted invoice with lines, total and balance |
| GET /invoices | farmer_id?, unpaid? | Invoices and balances |
| POST /invoices/{id}/payments | amount, method (cash or upi), reference? | Receipt and updated balance. UPI requires a unique reference. |

Channels are `call`, `missed_call`, `whatsapp` and `manual`. Field services are `rotavator`, `seed_drill`, `harvester` and `straw_reaper`. The server selects the billing basis and default rate. Only managers and owners can record a group rate override.

`approve` requires an awaiting-approval job and actual farmer confirmation; it records the authenticated actor and `approval_basis=farmer`. `dispute` moves an awaiting-approval job to disputed. `resolve-dispute` requires a disputed job, valid final idle hours and a nonempty reason. Only Manager or Owner may resolve it. Both approval routes lock billing measurements; an offline local approval is not billable until accepted by the server.

## Telephony integration (planned) · required P0

**POST /integrations/telephony/missed-calls** accepts `provider_event_id`, `business_number`, `caller_number` and `occurred_at` (timestamp with offset), authenticated by the selected provider's signature and freshness checks. An adapter maps the provider's documented event payload to these fields and validates that it represents a missed call. No staff session or browser CSRF token is used for this webhook. Provider-specific header names and payload mapping will be documented once the provider is selected.

Return 201 with `{"request_id":62,"status":"open"}` after committing a new missed-call request. A verified duplicate provider/event ID returns 200 with the same request ID. Reject invalid signatures with 401, a wrong destination number with 403, invalid fields with 422 and changed data under an existing event ID with 409. Return 503 for temporary ingestion failures so the provider can retry. Monitor delivery failures and reconcile using provider history; manual callbacks remain available during outages.

## Seed drill example (planned)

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

Use 400 for malformed JSON, 401 for missing sessions, 403 for denied actions, 404 for missing records or records the person may not see, 409 for scheduling, stale-version or state conflicts and 422 for invalid values such as overpayment. Offline clients retain pending data on these errors; 401 pauses sync for sign-in and 409 requires review without overwriting server data.

**409 Conflict** leaves the existing schedule unchanged.

```json
{"error":{"code":"RESOURCE_BUSY","message":"Tractor 8 is already reserved.","resource_ids":[8]}}
```

Dispatch integration with maintenance, breakdown reports from operators, operator pay, tool loans, owner reporting and automated messages are later releases and have no v1 endpoints yet.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)
