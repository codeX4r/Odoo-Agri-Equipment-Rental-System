# API contract | v1 draft

REST endpoints for the [MVP](PRD.md). **Accounts, operator field work, diesel logs, work hours and operator leave are built. All other endpoints are planned.** Every endpoint starts with `/api/v1`, and the paths below leave it out. For example, `GET /bookings` is `GET /api/v1/bookings`. `GET /health` needs no sign-in and returns 200, or 503 when the database or Redis is not reachable. All examples use JSON over HTTPS.

## Conventions

- Sign in to get a session cookie. Send it on protected requests. For authenticated writes, including logout, also send the current `csrf_token` as `X-CSRF-Token`. Login and farmer registration need neither. Planned dispatch and billing are for managers and owners. Operators access only their assigned jobs and related bookings.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each business POST, 1 to 200 visible ASCII characters. The account endpoints do not use it. Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.

## Account endpoints (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| POST /auth/register | Public, farmers only | name, email, password, phone? | Farmer account (201). Does not sign in. |
| POST /auth/login | Public | email, password (strings) | user, csrf_token and 12-hour session cookie |
| GET /auth/me | Signed in | None | user, csrf_token |
| POST /auth/logout | Signed in | None | 204, current session ends |
| POST /auth/password | Signed in | current_password, new_password | user, new csrf_token. Signs out other devices. |
| GET /users | Owner | None | `{"items":[]}` with all staff, no paging |
| PATCH /users/{id} | Owner | name?, role?, active?, temporary_password? | Updated user |

All five roles can use login, `/auth/me`, logout and password change. The server reads the role from the account. The `/users` routes only manage staff (`owner`, `manager`, `operator`, `mechanic`). A `farmer` is omitted from the list. There is no endpoint that creates staff. `POST /users` returns 404 for an owner. Assigning the `farmer` role through `PATCH /users/{id}` returns 422, and updating an existing farmer by ID returns 404 for an otherwise valid staff update.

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
| ALREADY_EXISTS | 409 | Phone or email already in use |
| OWN_ACCOUNT, LAST_OWNER | 409 | The change could leave no working owner |
| TOO_LARGE | 413 | JSON body exceeds 100 KB |
| INVALID_INPUT | 422 | See `fields` in the error |
| WRONG_PASSWORD, SAME_PASSWORD | 422 | Password change refused |
| TOO_MANY_ATTEMPTS | 429 | A 15-minute window allows five failures per email and IP pair, or 50 per IP across emails. Registration allows 50 requests per IP, including successful ones. |
| SERVER_ERROR | 500 | Unexpected server error |
| SERVICE_UNAVAILABLE | 503 | Login and registration are paused because Redis is not reachable |

See [how authentication works](AUTH.md) for a request walkthrough, check order and session changes.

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
| GET /leave | Yes | status?, operator_id?, cursor?, limit? | Leave requests, newest first. Operators see only their own. |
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
| PAST_DATE, FUTURE_TIME, BAD_PERIOD, OPERATOR_REQUIRED | 422 | Leave starts before today, diesel was filled in the future, the period is not 1 to 92 days, or no operator was named |

Bookings can only come from the [demo seed](../server/README.md#demo-accounts) until dispatch is built.

## Planned MVP endpoints

Fields are required unless marked with `?`. GET fields are query parameters. Braces in paths identify record IDs.

| Method and path | Input | Result |
|---|---|---|
| GET /farmers | phone? | Matching farmers |
| POST /farmers | name, phone, village, district | Farmer |
| POST /farmers/{id}/fields | crop, input_area, unit (acre or bigha) | Field with area_acres |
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

Use 400 for malformed JSON, 401 for missing sessions, 403 for denied actions, 404 for missing records, 409 for scheduling or state conflicts and 422 for invalid values such as overpayment.

**409 Conflict** leaves the existing schedule unchanged.

```json
{"error":{"code":"RESOURCE_BUSY","message":"Tractor 8 is already reserved.","resource_ids":[8]}}
```

Breakdown reports, operator pay, tool loans, maintenance, reporting and automated messages are later releases and have no v1 endpoints yet.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)
