# API contract | v1 draft

REST endpoints for the [MVP](PRD.md). **Everything here is built: accounts, farmers, workshop, field work, rates, machines, requests, groups, bookings, dispatch, bills and payments.** Every endpoint starts with `/api/v1`, and the paths below leave it out. For example, `GET /bookings` is `GET /api/v1/bookings`. Adding fields or endpoints stays in v1. A breaking change goes in `/api/v2`. `GET /health` needs no sign-in and returns 200, or 503 when the database or Redis is not reachable. All examples use JSON over HTTPS.

## Conventions

- Sign in to get a session cookie. Send it on protected requests. For authenticated writes, including logout, also send the current `csrf_token` as `X-CSRF-Token`. Login, farmer registration and the public request form need neither. Dispatch and billing are for managers and owners. Operators access only their assigned jobs and related bookings.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each business POST (not used by accounts, farmers and the public request form). Use 1 to 200 visible ASCII characters, or 1 to 120 for mechanics. Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.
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

P1 mechanic actions apply only to assigned tickets and necessary supporting records. Owner/Manager assign tickets and may manage all tickets. Farmer actions apply only to the farmer's own records. The built workshop follows the assignment: the office gives a repair to one mechanic with `POST /repairs/{id}/assign`. It cannot change the steps of a repair yet.

## Account endpoints (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| GET /places | Public | None | `items`: each state with its `districts` (id, name), 790 in all. For the sign-up form. |
| POST /auth/register | Public, farmers only | name, email, password, phone, village, district_id | Farmer account and farmer record (201). Does not sign in. |
| POST /auth/login | Public | email, password (strings) | user, csrf_token and 12-hour session cookie |
| GET /auth/me | Signed in | None | user, csrf_token |
| POST /auth/logout | Signed in | None | 204, current session ends |
| POST /auth/password | Signed in | current_password, new_password | user, new csrf_token. Signs out other devices. |
| GET /users | Owner | type? (`staff` or `farmer`), search?, cursor?, limit? | All staff without paging. `type=farmer` returns farmer accounts in pages. `search` (name or email) applies to farmers only. |
| POST /users | Owner | name, email, role (`owner`, `manager`, `operator`, `mechanic`), temporary_password, phone? | Staff account (201). They must set their own password at the first sign-in. |
| PATCH /users/{id} | Owner | name?, role?, active?, temporary_password?, move_bookings? | Updated user. An operator with planned work is refused with 409 `OPERATOR_BOOKED`, unless `move_bookings` (true) returns the work to the queue. |

All five roles can use login, `/auth/me`, logout and password change. The server reads the role from the account. Only the owner creates staff, with `POST /users`. It cannot create a farmer. The owner can rename, block or reset a farmer, but giving a farmer a role returns 409 `FARMER_ACCOUNT`. Assigning the `farmer` role to staff returns 422.

The [demo accounts](../server/README.md) include `farmer@dharti.example`. There is no phone login, SMS verification or email verification. Email is trimmed and lowercased. Login accepts a password string of 1–128 characters. New and temporary passwords require 10–128 characters. A temporary password allows only the `/auth` routes until changed.

### Farmer registration

Send `POST /auth/register` with:

```json
{"name":"Demo Farmer Two","email":"farmer2@dharti.example","password":"demo-pass-123","phone":"9000000002","village":"Sanwer","district_id":1}
```

The mobile number, village and district are compulsory. `district_id` comes from `GET /places`, which also gives the state. The farmer record is saved together with the account. If staff already saved a farmer with this number, only the account is made and staff connect the two, because a number alone does not prove who is asking. The server always saves the role as `farmer`. Any extra field, including `role`, returns 422, even when an owner is signed in. The response is **201 Created** with the account, no cookie and no `csrf_token`. The farmer then signs in through `/auth/login`. The ID is illustrative.

```json
{"id":18,"name":"Demo Farmer Two","phone":"9000000002","email":"farmer2@dharti.example","role":"farmer","active":true,"must_change_password":false}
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
| GET /districts | Signed in | None | `{"items":[]}` with state, acres_per_bigha and bigha_size_id. Only districts with a bigha size or with farmers. `acres_per_bigha` is null until the owner sets it. |
| POST /districts | Owner | state, name, and either bigha_size_id or acres_per_bigha | District (201). For a known district without a size, this sets the size. |
| PATCH /districts/{id} | Owner | Either bigha_size_id or acres_per_bigha | District. Saved fields do not change. |
| GET /farmers | Owner, manager | search? (name, village or phone), cursor?, limit? | Farmers with field_count and total_acres |
| POST /farmers | Owner, manager | name, phone, village, district_id | Farmer (201) |
| GET /farmers/{id} | Owner, manager | None | Farmer with fields |
| PATCH /farmers/{id} | Owner, manager | name?, phone?, village?, district_id? | Farmer |
| POST /farmers/{id}/fields | Owner, manager | crop, input_area, unit (`bigha` or `acre`), name? | Field with area_acres (201) |
| PATCH /farmers/{id}/fields/{fieldId} | Owner, manager | name?, crop?, input_area?, unit? | Field |
| POST /farmers/{id}/account | Owner, manager | email of a farmer account | Farmer linked to that account (200) |
| GET /me/farmer | Farmer | None | Own farmer record with fields |
| POST /me/farmer | Farmer | phone, village, district_id | Own farmer record (201). The name comes from the account. |
| PATCH /me/farmer | Farmer | name?, village?, district_id? | Own farmer record |
| POST /me/farmer/fields | Farmer | crop, input_area, unit, name? | Field (201) |
| PATCH /me/farmer/fields/{fieldId} | Farmer | name?, crop?, input_area?, unit? | Field |

Example: **POST /me/farmer/fields** with `{"crop":"Soybean","input_area":"4.8","unit":"bigha"}` for a farmer in Indore (factor 0.625, see [bigha sizes](BIGHA.md)) returns **201 Created**. The ID is illustrative.

```json
{"id":1,"crop":"Soybean","input_area":"4.8","unit":"bigha","acres_per_unit":"0.625","area_acres":"3.00"}
```

| Code | Status | Meaning |
|---|---|---|
| BIGHA_NOT_SET | 422 | The field is in bigha, but the district has no bigha size yet. Use acres. |
| PROFILE_MISSING | 404 | The farmer has an account but no farmer record yet |
| PROFILE_EXISTS | 409 | The farmer already has a record |
| PHONE_KNOWN | 409 | The phone belongs to an existing record. Staff must link the account. |
| ALREADY_LINKED | 409 | The record or the account is already linked |
| UNKNOWN_DISTRICT | 422 | No district has this ID |
| UNKNOWN_BIGHA_SIZE | 422 | No researched size has this ID |
| AREA_TOO_SMALL | 422 | The area rounds to 0.00 acre |

A duplicate phone, or a duplicate district name in the same state, returns `ALREADY_EXISTS`.

## Mechanic endpoints (built)

Prefix all paths below with `/api/v1/mechanic`. Only signed-in mechanics with a permanent password can use these. Service plans, parts and history are shared. A repair is only seen and changed by the mechanic it was given to, others get 404. A ticket a mechanic opens is their own. POST requires both `X-CSRF-Token` and `Idempotency-Key` (1–120 characters). Retry with the same JSON field order. Use decimal strings for hours and INR, integers for stock counts. Lists other than tickets return the full set.

| Method and path | Input or result |
|---|---|
| GET /dashboard | Own open tickets with breakdowns first, broken_down, overdue, due_soon, next five service readings, to_buy and purchase_total |
| POST /service-plans | 201 · `{"machine_code":"HV-02","machine_type":"Harvester","meter_hours":"1080","next_service_hours":"1000","before_season":"Wheat, March"}`. Season is optional. |
| POST /service-plans/{code}/meter | `{"meter_hours":"1090.5"}` |
| GET /service-plans | Ascending hours_left with due values `overdue`, `due_soon` or `ok` |
| POST /parts | 201 · `{"name":"Belt","fits":"HV-02","stock":0,"minimum":2,"unit_price":"1250.50"}` |
| POST /parts/{id}/receive | `{"quantity":2}` with optional new `unit_price` |
| GET /parts | Inventory with status, to_buy and purchase_cost |
| POST /tickets | 201 · `{"machine_code":"HV-02","kind":"breakdown","issue":"Belt snapped","location":"Field 5"}`. Location is optional. Use `service` to start service immediately. It belongs to the mechanic who opens it. |
| GET /tickets | Own repairs, newest first, with `machine_type`, `village`, `district`, `reported_by` and `phone`. Optional machine_code, status, cursor and limit. |
| GET /tickets/{id} | Own ticket, or any fixed one, with the same details, current service plan, parts and chronological events |
| POST /tickets/{id}/status | Submit one transition below. Returns the updated ticket. |
| GET /history/{code} | Completed work, parts, total parts_cost, current plan and latest completed service. Optional ISO timestamps `from` inclusive and `until` exclusive filter completed work and its total. |

Start or resume with `{"status":"in_repair"}`. Pause with `{"status":"waiting_for_part","needed_part_id":1}`. Both accept an optional ISO timestamp `ready_at`. Resume before closing. Include every requested part once. A service requires `next_service_hours`, which is optional for breakdowns.

```json
{"status":"fixed","work_done":"Replaced belt","hours_spent":"2.5","parts":[{"part_id":1,"quantity":1}],"next_service_hours":"1300"}
```

Missing session returns 401, role or CSRF denial 403, missing records 404 and invalid bodies or missing keys 422. Duplicate plans, duplicate parts, a second open ticket, a lower meter, invalid transitions and unavailable parts return 409. A failed close leaves the ticket, stock and service plan unchanged.

## Operator endpoints (built)

### Optional offline replay (built)

For Farmer and Mechanic, GET /auth/me includes X-Session-Expires and X-Portal-Sync (1). The optional X-Portal-Account header must match the session role and ID, for example `farmer:7`. A mismatch returns 403 ACCOUNT_CHANGED. All normal role, cookie and CSRF checks apply.

- POST /me/rentals/requests accepts optional `expected_field` with crop and area_acres strings from GET /me/farmer. A changed crop or size returns 409 STALE_VERSION. Decisions keep the existing job If-Match and Idempotency-Key.
- GET /mechanic/dashboard?offline=1 adds inventory, plan and event details for open assigned tickets. POST /mechanic/tickets/{id}/status accepts optional X-Ticket-Snapshot, a compact JSON array of ticket ID, assigned_at (ISO timestamp or null), status and event count. A stale snapshot returns 409 STALE_VERSION. A matching receipt replays after assignment verification.
- POST /mechanic/tickets/{id}/photos requires this snapshot, UUID Idempotency-Key and the existing filename and content_base64 photo format (JPEG or PNG, up to 5 MiB, ten per mechanic per ticket). Returns 201 with id and photo_id. GET /mechanic/tickets/{id} includes the caller's photo_ids. GET /mechanic/tickets/{id}/photos/{photo_id} requires current assignment and the uploader's session. Keep the receipt rows for image retrieval.

Existing online requests keep their payloads. The [operator client](OFFLINE.md) reads GET /auth/me with no caching. An operator response includes X-Session-Expires (ISO time) and X-Operator-Sync (1). The optional X-Operator-Id request header must match the authenticated operator. A mismatch returns 403 ACCOUNT_CHANGED. A missing or old capability header pauses replay.

GET /bookings?field_work=1&status=scheduled&limit=100 returns the existing page shape for operators with each item containing booking, job, broken and a null bill. The same option works for in_progress and completed. The ordinary work endpoint still provides current bill information when authorized.

For queued start, pause, resume, photo, finish, stop, fuel and breakdown POSTs, send X-Operator-Id and X-Work-Snapshot alongside the existing CSRF, Idempotency-Key and applicable If-Match headers. X-Booking-Id identifies the assigned booking for machine-only fuel. The snapshot is compact JSON in this order.

`[booking.id,start_at,end_at,sorted_resource_ids,field.id,field.area_acres,booking.status,job.id,job.version,meter.last_reading]`

Use the API strings for dates and decimals, ascending numeric resource IDs and null for absent job values or readings. The key binds the validated payload and snapshot. The API checks authorization and returns any matching receipt before comparing the locked work. A changed booking, machine, schedule, meter or job returns 409 WORK_CHANGED. An unavailable machine returns 409 MACHINE_UNAVAILABLE. Loss of visibility may return 404 NOT_FOUND. A retry can never authorize a different assignment. No new PostgreSQL objects are required.


Owners and managers can use all of these for every record. Operators can use the ones marked **Operator**, only for bookings they are assigned to now. Farmers can use approve, dispute and the photo for their own work. Someone else's booking, job or photo returns 404. Other roles get 403.

| Method and path | Operator | Input | Result |
|---|---|---|---|
| GET /bookings | Yes | date?, from?, to?, status?, search?, newest?, late?, operator_id?, equipment_id?, cursor?, limit? | Bookings in order of original receipt, with farmer, field and resources. `date` matches the start day in India, or the requested date while unscheduled. `from` and `to` are the first and last planned day. `search` matches farmer, village or booking number. `newest=true` reverses the order. `late=true` finds scheduled work whose time is over and that nobody started. An operator's filters only narrow their own list. |
| GET /bookings/{id}/work | Yes | None | `{"booking":{...},"broken":false,"job":null,"bill":null}`, where `broken` is true while the machine has an open breakdown, or the job with its version and photo list and the bill's id, total, paid and balance |
| POST /bookings/{id}/jobs | Yes | meter_start, checked? | Running job, version 1. `checked` accepts a reading more than 24 hours above the last one. The booking becomes `in_progress`. |
| POST /jobs/{id}/photos | Yes | filename, content_base64 | Photo ID and new job version. JPEG or PNG up to 5 MB, 10 per job, only while running. |
| GET /jobs/{id}/photos/{photo_id} | Yes | None | The image. Load it with `fetch` and credentials. |
| POST /jobs/{id}/finish | Yes | meter_end, idle_hours, actual_acres, photo_id, idle_reason?, note?, rest_later?, checked? | Job awaiting approval, and its machines are free. `idle_reason` is required when `idle_hours` is above 0. `rest_later` books the acres left at the same place in the queue. `checked` accepts more than 1.1 times the field. |
| POST /jobs/{id}/pause | Yes | reason (`rain`, `wet_field`, `fuel`, `waiting` or `other`), note? | Running job with an open entry in `pauses`. `note` is required for `other`. A long problem goes to `POST /breakdowns`, which pauses the job with the reason `breakdown`. |
| POST /jobs/{id}/resume | Yes | hours | Running job with the pause ended and its lost hours saved. Nobody has to allow it. Refused while the machine has an open breakdown. |
| POST /jobs/{id}/stop | Yes | meter_end, reason | Stopped job, when nothing could be done. The farmer pays nothing, a new booking keeps the place in the queue, and the hours are paid. |
| POST /jobs/{id}/approve | Farmer only | farmer_confirmed (true) | Approved and invoiced job (`status: "invoiced"`, with `invoice_id`). Marks the booking `completed` and creates its bill in the same transaction. Operators, managers and owners get 403. |
| POST /jobs/{id}/dispute | Farmer only | reason | Disputed job, blocked from billing. Operators, managers and owners get 403. |
| POST /jobs/{id}/resolve-dispute | No | idle_hours, actual_acres?, reason | Approved job with `approval_basis` `dispute_resolution`. `farmer_confirmed` stays false. |
| GET /leave | Yes | status?, operator_id?, cursor?, limit? | Leave requests, newest first, with `operator_id` and the `operator` name. Operators see only their own. |
| POST /jobs/{id}/correct | No | idle_hours, actual_acres?, reason | Approved job with new numbers, before it is billed. It no longer counts as the farmer's consent, so `approval_basis` becomes `dispute_resolution`. |
| POST /jobs/{id}/collect | No | amount, method, reference? | Office, and the assigned operator for `cash` only (UPI gives 403). Cash stays on the operator's name until `POST /cash`. Returns the bill's id, total, paid and balance (201). Takes money for approved work and makes a bill for this job first when there is none. |
| POST /leave | Yes | from_date, to_date, reason, operator_id? | Pending request. Both days are included. Owners and managers must send `operator_id`. For an operator it is ignored. |
| POST /leave/{id}/approve | No | None | Approved leave, refused while the operator has booked work on those days |
| POST /leave/{id}/cancel | Yes | None | Leave taken back. Leave that has begun ends yesterday. |
| POST /leave/{id}/reject | No | None | Rejected leave |
| GET /fuel | Yes | equipment_id?, job_id?, cursor?, limit? | Diesel fills, newest first. Operators see only fills they recorded. |
| POST /fuel | Yes | job_id or equipment_id, litres, cost, filled_at? | Diesel fill. A job fill goes to the job's machine. Without a job, `job_id` is null and an operator can only name a machine they are booked to use. `filled_at` defaults to now. |
| POST /fuel/{id}/cancel | No | reason | Fill left out of lists and totals |
| GET /hours | Yes | from?, to?, operator_id? | Meter hours and lost hours of finished jobs, with totals. Defaults to the month so far, up to 92 days. Owners and managers must send `operator_id`. Pay is under `GET /pay`. |

Every POST needs `X-CSRF-Token` and `Idempotency-Key`. Photo upload, pause, resume, finish, approve, dispute, resolve-dispute and correct also need `If-Match` with the job's latest `version`, for example `If-Match: "2"`. Each of them raises the version by 1, and the response carries the new one. Checks run in this order: current access, repeated key, version, job status and values. A retry of a successful request therefore works after the version has moved on, but not after the work is reassigned. A failed request does not use up its key.

Readings, hours, acres and money are strings with at most 2 decimals. Built endpoints return timestamps in UTC. `leave_at` is the time to leave the yard. `pauses` lists every time the work stood still, with `reason`, `note`, `started_at`, `ended_at` and `hours`; the last two are null while it is paused. Finishing or stopping a paused job ends the pause by the clock. `billing` is null until the job is finished, a proposal while it awaits approval or is disputed, and final once approved.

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
| ALREADY_PAUSED, NOT_PAUSED | 409 | The job is already paused, or there is no pause to end |
| MACHINE_BROKEN | 409 | The machine is not repaired yet, and the job has not moved to another one |
| PAUSE_TOO_LONG | 422 | All lost hours of the job together are more than have passed since it began. 24 hours always pass. `highest_hours` holds the limit. |
| NO_MACHINE | 409 | No machine with an hour meter is assigned |
| TOO_MANY_PHOTOS | 409 | The job already has 10 photos |
| LEAVE_OVERLAP | 409 | Pending or approved leave covers some of these days. `leave_id` names it. |
| OPERATOR_BOOKED | 409 | The operator has work on the leave days. `booking_ids` lists it. |
| TOO_LARGE | 413 | The photo is over 5 MB |
| IDEMPOTENCY_KEY_REQUIRED, VERSION_REQUIRED | 422 | A required header is missing or malformed |
| METER_TOO_LOW | 422 | Below the previous reading in `last_reading` |
| TOO_MANY_HOURS | 422 | The end reading, or the last one of a replaced machine, is more hours above the start than have passed since the job began. 24 hours always pass. `highest_reading` holds the limit. |
| IDLE_TOO_LONG, ACRES_REQUIRED, PHOTO_NOT_FOUND, BAD_PHOTO | 422 | Time lost exceeds the meter hours, acre-based work has no acres, the photo is not on this job, or the file is not a JPEG or PNG |
| STORAGE_UNAVAILABLE | 503 | Photo storage is not set up or not answering. Nothing was saved. Send the same request again. |
| PAST_DATE, FUTURE_TIME, BAD_PERIOD, OPERATOR_REQUIRED | 422 | Leave starts before today, diesel was filled in the future, the period is not 1 to 92 days, or no operator was named |

## Office endpoints (built)

Owners and managers only, unless the table says otherwise. Every POST except the public form needs `X-CSRF-Token` and `Idempotency-Key`. PATCH needs only the CSRF token.

| Method and path | Input | Result |
|---|---|---|
| GET /rates | None. Farmers can read it too. | The usual price: service, basis, rate and `confirmed`, which is false for a sample price. `others` has the same for the other ways to book. |
| PATCH /rates/{service} | rate, basis? (`hour`, `acre`, `week`, `month`, default the usual one). **Owner only.** | New rate. Existing bookings keep theirs. |
| GET /equipment | None | Machines and seed drills with meter, next service, `status` (`available`, `working`, `returning`, `maintenance`, `breakdown`, `in_repair`, `out_of_use`), `issue`, `busy_until` when it is reserved now, and scheduled `booking_ids` |
| POST /equipment | code, kind (`tractor`, `seed_drill`, `harvester`, `straw_reaper`), meter_hours?, next_service_hours?. **Owner only.** | Bookable machine (201). Both hours are required unless it is a seed drill, and create its service plan. |
| PATCH /equipment/{id} | in_use. **Owner only.** | Machine. Taking it out of use is refused while it has work. |
| POST /public/requests | name, phone, village, district, machine, wanted_date, is_group, crop?, input_area?, unit?, note? **No sign-in.** | `{"request_id":62}` (201). `machine` is a service or `tool`. Other machines need crop, area and unit. 20 requests per address in 15 minutes. The same request within 10 minutes returns the first number. |
| GET /requests | status? (`open`, `converted`, `closed`), cursor?, limit? | Requests with the saved farmer found by phone, and `counts`. Open ones are oldest first. |
| GET /requests/{id} | None | One request |
| POST /requests | channel (`call`, `missed_call`, `whatsapp`), phone, name?, village?, machine?, wanted_date?, is_group?, note? | Open request (201). Only the phone is needed. |
| POST /requests/{id}/callback | Empty object | Marked as called without an answer. It stays open. |
| POST /requests/{id}/close | reason | Closed request |
| GET /groups, POST /groups | name, contact_id, families, service, agreed_rate, request_id? | Groups with their bookings. A request passes on its time and becomes `converted`. |
| POST /groups/{id}/bookings | requested_date, village, district_id, unit, crop, rows (up to 50) with phone, name?, size? | The group with `added` (201). Books many families at the agreed rate and saves new farmers and fields. A saved farmer needs only the phone. Saves all rows or none. |
| POST /bookings | field_id, service, requested_date, crop?, request_id?, group_id?, follow_up_id? | Queued booking (201) with `queue_place`. The rate comes from the group or the standard rate, and `received_at` from the group or request. |
| POST /bookings/together | As above, with `services` (1 to 5, the same one twice for two machines) in place of `service` | `items` (201), all queued or none. With a group, every machine must be the work of the group. |
| GET /farmers/{id}/rentals/times, GET /farmers/{id}/rentals/hire | As the [farmer's own](#tools-pay-and-reports-built) `/me/rentals` routes, and request_id? | Free times and prices for this farmer, by the same rules. `request_id` gives the place in the queue of that call. |
| POST /farmers/{id}/rentals/bookings | As `POST /me/rentals/bookings`, and crop?, request_id?, follow_up_id? | `items` (201): one scheduled booking for each machine, all or none. A request becomes `converted`. The limit of 10 booked machines is only for farmers who book online. |
| GET /bookings/{id} | None | booking, queue_place, job, invoice (`id`, `paid`) and history `events` |
| GET /bookings/{id}/options | start_at, end_at, travel_minutes? | Every resource the work needs, with `service_hours_left` (below 0 when late) and `reason` null when free, otherwise `booked`, `returning`, `maintenance`, `on_leave`, `in_repair`, `out_of_use` or `stopped`. `waiting_longer` counts people who asked earlier. |
| POST /bookings/{id}/schedule | start_at, end_at, resource_ids, travel_minutes? (default the time of the village, or 30), early_reason? | Scheduled booking. Replaces an earlier schedule in one step, or changes nothing. For a hire only the days of start_at and end_at count, and `units` follows them. |
| POST /bookings/requeue | booking_ids, reason | All of them back in the queue at their old place, or none |
| POST /bookings/{id}/change | field_id?, service?, requested_date?, crop? | Corrected booking at the same place in the queue. Only while it is queued. New work gets today's standard rate, and the work of a group or harvest follow-up cannot change. |
| POST /bookings/{id}/swap | resource_id, old_meter_end, new_meter_start, until | Running job on another machine of the same kind, held until `until` (within 24 hours), or to the last day of a hire. The hours on the first machine stay in the job as `earlier_hours`. |
| POST /bookings/{id}/continue | acres, reason | The rest of finished work as a new booking (201) with the same price and place in the queue. Once for each booking. Not for a hire. |
| POST /jobs/{id}/correct-meter | meter_start, meter_end? (once finished), reason | Job with corrected readings. Hours, pay and the machine follow. Not after the operator is paid, or while hourly work is billed. Hourly work the farmer approved becomes `dispute_resolution`. Needs `If-Match`. |
| POST /equipment/{id}/meter | meter_hours, reason. **Owner only.** | Machine with a corrected meter, also lower. Refused while it is working. |
| POST /requests/{id}/voice | content_base64 (OGG, M4A, MP3, AMR or WEBM, up to 5 MB) | Voice note saved (201), one for each request. `GET` on the same path returns the sound. |
| POST /invoices/farmer/{farmer_id}/payments | amount, method, reference? | One payment for all open bills of a farmer (201), the oldest first |
| POST /bookings/{id}/cancel | reason | Cancelled booking. Not possible once work has started. |
| GET /schedule | date? | All machines and operators for one day, and that day's bookings |
| GET /jobs | status?, cursor?, limit? | Jobs with booking, `invoice_id`, `invoice_total`, `invoice_balance` and diesel litres, and `counts` by status |
| POST /invoices | job_ids | One bill (201) with a line for each approved job of one farmer |
| GET /invoices, GET /invoices/{id} | status? (`open`, `paid`, `cancelled`), search?, farmer_id?, cursor?, limit? | Bills with `lines` for jobs, `tools` for returned tools, payments, balance and `status` (`unpaid`, `partial`, `paid`, `cancelled`). `old_due` marks a balance from the paper khata, which has no lines. |
| GET /invoices/summary | None | Billed today and in 7 days, received today, and money owed in total and by village. `late_tools` and `late_tools_owed` count tools not returned in time and their cost so far, which is not in `owed` yet. |
| POST /invoices/{id}/payments | amount, method (`cash`, `upi`), reference? | Updated bill (201). UPI needs a reference that was never used. Cash has none. |
| POST /invoices/{id}/payments/{payment_id}/cancel | reason | Bill with the higher balance. The UPI reference can be used again. |
| POST /invoices/{id}/cancel | reason | Cancelled bill, only without payments. Its jobs can be corrected and billed again. Tool charges next to jobs move to another bill. Cancelling a bill with only tools drops the charge. |
| POST /invoices/old-dues | farmer_id, amount, since?, note? | Old balance as a bill (201). It counts as owed, not as new income. |
| POST /farmers/import | rows (up to 200) with name, phone, village, district, field_name?, crop?, size?, unit?, old_due?, due_since? | Counts of `farmers`, `known`, `fields` and `dues`, and `problems` by row. Saved farmers keep their details, so the same rows can be sent again. |
| GET /repairs | None | Open repairs with `machine_type`, `village`, `district`, `reported_by`, `phone`, `mechanic` (null until one is chosen), steps, missing part and `ready_at`, the `mechanics` with their open repairs, the last 20 fixed, service due within 50 hours and parts below their minimum |
| GET /repairs/unassigned | None | Up to 20 reports that wait for a mechanic |
| POST /repairs/{id}/assign | mechanic_id | Gives the repair to one active mechanic, or moves it to another until it is fixed (`WRONG_STATUS` after that). Only this mechanic is alerted. |
| GET /messages | status? (`waiting`, `sent`), cursor?, limit? | What farmers should be told, with the Hindi `text`, the booking or bill, the count `waiting`, and `automatic` when a service sends them |
| POST /messages/{id}/sent | Empty object | Marked as shared |
| POST /messages/reminders | Empty object | `created` reminders for unpaid bills, except those reminded within 7 days or promised for a later day |
| GET /reports/diesel | from, to? | Hours, litres and normal litres for each machine. `high` means more than 25% above normal. |
| GET /activity | user_id?, search?, cursor?, limit?. **Owner only.** | Who changed what and why, newest first |
| PATCH /invoices/{id} | promised_on? or reminded? (true) | Updated bill. Refused once it is paid. |

| Code | Status | Meaning |
|---|---|---|
| RESOURCE_BUSY | 409 | A machine or operator cannot be used at this time. `resource_ids` names them unless two people booked at the same moment. |
| TIME_TAKEN | 409 | Someone else took the last machine or operator for this time |
| TIME_KEPT | 409 | The time is kept for farmers who asked earlier |
| TOO_MANY_BOOKINGS | 409 | The farmer would have more than 10 booked machines |
| TIME_NOT_OFFERED | 422 | The start is not one of the times shown |
| MACHINE_BOOKED | 409 | The machine has work. `booking_ids` lists it. |
| REFERENCE_USED | 409 | This UPI or online reference is already recorded |
| BILL_HAS_PAYMENTS | 409 | Cancel the payments before the bill |
| BILL_CANCELLED | 409 | Nothing can change on a cancelled bill |
| ALREADY_PAID | 409 | The bill needs no promise or reminder |
| REASON_REQUIRED | 422 | `waiting_longer` people asked earlier for the same work by that day. Send `early_reason`. |
| REQUEST_USED | 409 | The request is already booked for another phone number |
| GROUP_FULL | 409 | All families of the group are booked |
| ALREADY_CONTINUED | 409 | The rest of this work is already booked |
| ALREADY_PAID_OUT | 409 | The operator is already paid for these hours |
| METER_JUMP, TOO_MANY_ACRES | 422 | Unusual number. Look again and send `checked`. |
| NOTHING_LEFT | 422 | The whole field is done or the work is a hire, so there is no rest to book |
| BAD_ACRES | 422 | More acres than the field, or than what is left of it. `acres` is the most. |
| BAD_PERIOD | 422 | The last day is before the first |
| PERIOD_TOO_LONG | 422 | A hire is longer than `max_days` (92) |
| WRONG_RESOURCES | 422 | Not exactly one of each resource the work needs |
| WRONG_SERVICE | 422 | The group agreed a rate for other work |
| BAD_TIME | 422 | The end is not after the start, the slot is over 24 hours, or a farmer chose a day more than 90 days ahead |
| TOO_LITTLE | 422 | An online payment is below ₹1 |
| NOT_PAID | 422 | The payment gateway did not sign this payment |
| GATEWAY_FAILED | 502 | The payment gateway did not make an order |
| PAYMENTS_OFF | 503 | `TEST_PAYMENTS` is off |
| TOO_MUCH | 422 | The payment is more than `balance` |
| ROWS_TO_CORRECT | 422 | Nothing was saved. `problems` lists each `row`, counted from 1, with a `message`. |
| MANY_FARMERS | 422 | The jobs belong to different farmers |

`approve` requires an awaiting-approval job and actual farmer confirmation. It records who pressed the button and `approval_basis=farmer`. `resolve-dispute` may correct the acres and the idle hours. The operator client only displays the decision returned by the server.

## Tools, pay and reports (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| GET /settings | Owner, manager | None | tool_day_rate, tool_late_rate, tool_deposit, operator_wage, work_day_hours, the normal litres for an engine hour (tractor_litres, harvester_litres, straw_reaper_litres), acre_discount_from and acre_discount_percent |
| PATCH /settings | Owner | Any of these | Settings. A tool that is out and a job that is paid keep their prices. |
| GET /settings/buffers | Owner, manager | None | `items` with `kind`, `return_days` and `maintenance_days` after a hire |
| PATCH /settings/buffers/{kind} | Owner | return_days, maintenance_days (0 to 30) | The days of `tractor`, `seed_drill`, `harvester` or `straw_reaper`. Hires already booked keep theirs, until one is moved or finished. |
| GET /tools | Owner, manager | None | Every tool with `status` (`in_store`, `out`, `in_repair`) and its open loan |
| GET /tools/returned | Owner, manager | cursor?, limit? | Returned loans, newest first |
| POST /tools | Owner | code, kind (`battery_sprayer`, `water_pump`) | Tool (201) |
| POST /tools/{id}/give | Owner, manager | farmer_id, due_on (after today), condition, request_id? | Loan (201) with the prices and deposit of today |
| POST /tools/loans/{id}/return | Owner, manager | condition, damage (`"0"` for none), method (`cash`, `upi`, `later`), reference (UPI only) | Settled loan with `invoice_id`. Cash and UPI make a paid bill. `later` adds the charge to the farmer's newest unpaid bill, or makes one. Damage sends the tool to repair. |
| POST /tools/{id}/repaired | Owner, manager | Empty object | Tool back in store |
| POST /breakdowns | Owner, manager, assigned operator | booking_id, issue, location?, phone? (the operator's own number when left out) | ticket_id, equipment and `waiting_bookings` (201). The manager is told, the machine cannot be booked, and no mechanic sees it until one is chosen. |
| GET /follow-ups | Owner, manager | None | One row for each harvest from the moment the operator finishes it, with `status` (`open`, `callback`, `booked`, `declined`), and `waiting`. `booking` is the straw reaper: id, status, start_at and `by_farmer` (true when the farmer booked it). |
| POST /follow-ups/{id}/status | Owner, manager | status (`open`, `callback`, `declined`), note? | Follow-up. `POST /bookings` with `follow_up_id` books the straw reaper. Without it, a straw reaper for the same field is joined to its last harvest of the past 45 days. |
| GET /pay | Owner, operator | None | wage, unpaid approved hours for each operator, and past payouts. Operators see only their own. |
| POST /pay | Owner | operator_id, amount | Payout (201) for all unpaid approved work. `amount` must match the server's sum. |
| GET /reports/money | Owner | from, to? | Income, diesel, repairs, wages, hours and busy share for each machine, with totals, bills and money received. `tool_income` is the charges for tools returned in the period. Money paid for them is already in `received_cash` and `received_upi`. |
| GET /cash | Owner, manager, operator | None | Cash each operator carries with its payments, and the last 20 handovers. Operators see only their own. |
| POST /cash | Owner, manager | operator_id, amount | Handover (201) of all cash the operator carries. `amount` must match. |
| GET /villages | Owner, manager | None | Villages of saved farmers with `travel_minutes`, or null |
| PUT /villages/drive | Owner, manager | from, to, minutes (0 to 240, or null to remove) | Drive between two villages. Without one a machine is planned through the yard. |
| GET /push | Mechanic | None | `key` for browser alerts, or null when they are off |
| POST /push, POST /push/off | Manager, mechanic | The browser's subscription, or its endpoint | Alerts on this device, also while the website is closed: new breakdowns for managers, own new repairs for mechanics |
| PUT /villages | Owner, manager | name, travel_minutes (0 to 240, one way) | Saved drive. Used for schedules made afterwards. |
| GET /loans, POST /loans | Owner | equipment_id, bank, emi, next_due, left | Loans with `status` (`due`, `due_today`, `overdue`, `paid`) and the last 12 payments |
| POST /loans/{id}/payments | Owner | due_on (the instalment shown), paid_on? | Loan with the next due day (201) |
| POST /loans/{id}/payments/undo | Owner | due_on (the last one), reason | Loan as before that payment |
| GET /subsidies, POST /subsidies | Owner | equipment_id, price, percent? (default 40), applied_on | Claims with `claim`, `stage`, `next_stage` and steps |
| POST /subsidies/{id}/steps | Owner | stage, done_on, note?, received? | Claim one step further, or `rejected`. `received` needs the amount. |
| GET /me/rentals | Farmer | None | Own open requests, bookings with `queue_place` and the villages `ahead`, bills and tools. `harvests` are finished harvests of the past 45 days without a straw reaper: id, field, harvested_at, acres, and the price for these acres (rate, estimate). It leaves out a field with an open straw reaper request. `online_payment` is false while online payment is off. |
| GET /me/rentals/machines | Farmer | None | Each machine for hire with `available`, `status` (`available`, `booked`, `working`, `returning`, `maintenance`, `breakdown`, `in_repair`) now, and `free_from` when known. No names or faults. The website does not show this at present. |
| GET /me/rentals/times | Farmer | type (`hour` with hours 1 to 12, or `acre` with acres?, default the whole field), field_id, service (one, or up to 5 wanted together such as `rotavator,rotavator,harvester`), from? (default today, up to 90 days ahead) | Seven days of start times. Each has `start_at`, `end_at`, `free` (how often everything asked for is there), `status` (`free`, `kept`, `full`) and `taken` machines with a reason. Also `hours`, `rate`, `full_rate`, `discount_percent`, `estimate` for everything, `lines` with the count and price of each kind of machine, `machines`, and `free_days`: each day with a free start in the 35 days from `from`, with the `hours` it can start, so a full day can offer the next ones. The website shows neither `machines` nor `taken`. Names of other farmers are never sent. No times when `hours` is above `max_hours`. |
| GET /me/rentals/hire | Farmer | field_id, service (as above), unit (`week`, `month`), from (tomorrow or later), to | `units`, price, `status`, `free`, `buffers` with `return_until` and `ready_at` for each kind of machine, `ready_at` when the last one can go out again, `machines` with `reason` and `busy_until`, and `next_from`, the first later day with the same number of days free (up to 60 days on). `next_dates` has the first four of them. The website does not show `machines` or `buffers`. |
| POST /me/rentals/bookings | Farmer | field_id, services (1 to 5, the same one twice for two machines), and `type`: `hour` with start_at and hours, `acre` with start_at and acres, or `hire` with unit, from and to | `items` (201): one scheduled booking for each machine, with its operator. All are booked or nothing is saved. Machines of the same kind share the acres. Uses the farmer's queued booking or open request for the same field and work. A field can have several bookings at one time. At most 10 booked machines. |
| POST /me/rentals/bookings/{id}/cancel | Farmer | Empty object | Own booking cancelled, until work starts |
| POST /me/payments | Farmer | invoice_id, amount (1 or more, up to the balance) | Order (201) with `order_id`, `amount` and `razorpay_key`, which is null when our own test page is used. Nothing is paid yet. |
| POST /me/payments/{order_id}/confirm | Farmer | With Razorpay: payment_id, signature. Otherwise an empty object. | The bill with the payment (`method` is `online`). Safe to repeat. |
| POST /me/rentals/harvests/{id}/decline | Farmer | Empty object | `{"id":1,"status":"declined"}`. No straw reaper wanted. 409 `WRONG_STATUS` when one is booked. |
| POST /me/rentals/requests | Farmer | field_id, machine, wanted_date, note? | Request (201) in the office inbox. At most 10 open. |
| POST /me/rentals/requests/{id}/cancel | Farmer | Empty object | Cancelled request, while nobody has answered it |

**POST /me/rentals/bookings** with `{"type":"hire","field_id":7,"services":["seed_drill"],"unit":"week","from":"2027-01-04","to":"2027-01-11"}` books 8 days and returns one booking in `items` with `"basis":"week"`, `"units":2`, `"rate":"36000.00"` and `"ready_at":"2027-01-13T18:30:00.000Z"`, which is the start of 14 January in India.

**POST /tools/loans/11/return** with `{"condition":"Cracked tank","damage":"250","method":"cash"}`, three days late after a one-day hire, returns `"hire":"300.00"`, `"late_charge":"900.00"`, `"collected":"1200.00"` and `"refund":"750.00"`.

| Code | Status | Meaning |
|---|---|---|
| TOOL_OUT, TOOL_IN_REPAIR | 409 | The tool cannot be given out now |
| ALREADY_REPORTED | 409 | The machine already has an open ticket, named by `ticket_id` |
| AMOUNT_CHANGED | 409 | More work was approved, or more cash collected, since the amount was shown |
| NO_CASH | 409 | The operator carries no cash |
| NOTHING_TO_PAY | 409 | The operator has no unpaid approved work |
| TOO_MANY_REQUESTS | 409 | The farmer already has 10 open requests |

## Telephony integration (built, off until a provider is connected)

**POST /integrations/telephony/missed-calls** accepts `provider_event_id`, `business_number`, `caller_number` and `occurred_at` (timestamp with offset), signed with `TELEPHONY_SECRET`. `X-Timestamp` holds the Unix time in seconds, at most 5 minutes old, and `X-Signature` the hex HMAC-SHA256 of `timestamp.body`. No staff session or CSRF token is used. A small adapter must map the chosen provider's own format to these fields. That adapter is not built, because no provider is chosen.

It answers 503 `TELEPHONY_OFF` until `TELEPHONY_SECRET` and `TELEPHONY_NUMBER` are set. It returns 201 with `{"request_id":62,"status":"open"}` after committing a new missed-call request. A verified duplicate provider/event ID returns 200 with the same request ID. Reject invalid signatures with 401, a wrong destination number with 403, invalid fields with 422 and changed data under an existing event ID with 409. Return 503 for temporary ingestion failures so the provider can retry. Monitor delivery failures and reconcile using provider history; manual callbacks remain available during outages.

## Seed drill example

**POST /bookings/42/schedule** reserves tractor 8, drill 14 and operator resource 23.

```json
{
  "start_at": "2027-06-15T06:00:00+05:30",
  "end_at": "2027-06-15T09:00:00+05:30",
  "resource_ids": [8, 14, 23]
}
```

**200 OK** returns the booking, shortened here. The website writes the Hindi message from it.

```json
{
  "id": 42,
  "status": "scheduled",
  "leave_at": "2027-06-15T00:00:00.000Z",
  "start_at": "2027-06-15T00:30:00.000Z",
  "end_at": "2027-06-15T03:30:00.000Z",
  "back_at": "2027-06-15T04:00:00.000Z",
  "rate": "900.00",
  "basis": "acre",
  "resource_ids": [8, 14, 23]
}
```

After approval of 3 acres at ₹900 per acre, **POST /invoices** with `{"job_ids":[56]}` returns **201 Created**, shortened:

```json
{
  "id": 71,
  "lines": [{"job_id":56,"service":"seed_drill","basis":"acre","quantity":"3.00","rate":"900.00","amount":"2700.00"}],
  "total": "2700.00",
  "paid": "0.00",
  "balance": "2700.00",
  "status": "unpaid"
}
```

**POST /invoices/71/payments** with `{"amount":"1000.00","method":"upi","reference":"DEMO-71"}` returns **201 Created** with the same bill, now `"paid":"1000.00"`, `"balance":"1700.00"` and `"status":"partial"`.

## Errors

Use 400 for malformed JSON, 401 for missing sessions, 403 for denied actions, 404 for missing records or records the person may not see, 409 for scheduling, stale-version or state conflicts and 422 for invalid values such as overpayment. Offline clients retain pending data on these errors; 401 pauses sync for sign-in and 409 requires review without overwriting server data.

**409 Conflict** leaves the existing schedule unchanged.

```json
{"error":{"code":"RESOURCE_BUSY","message":"Tractor 8 is already reserved.","resource_ids":[8]}}
```

## Automatic messages (built, off until a service is connected)

With `MESSAGE_URL` and `MESSAGE_SECRET` set, the server sends each waiting message after two minutes as `{"id":"notice-12","to":"+91...","kind":"confirmed","text":"..."}`, signed like the missed calls. Any 2xx answer marks it as sent. It tries five times, ten minutes apart, and then leaves the message for staff. The `id` stays the same, so the service can ignore repeats.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)

## Crop planning (implemented)

GET /api/v1/alerts?lang=hi&limit=25 returns items, next_cursor and weather. Optional lang is en (default) or hi. Standard cursor and limit (1–100) apply. FARMER sees only fields linked by session user ID. MANAGER and OWNER see all fields. No profile or fields gives an empty page. Existing session errors apply (401 signed out, 403 unauthorized, 422 invalid query including farmer_id).

Items contain id, name, crop, farmer_id, village, district, location (city or null), calendar (season and windows with task, from and to in YYYY-MM, or null), and counts open, queued, scheduled, running and past. Weather entries contain city and forecast (null when unavailable, otherwise ISO time and fetched, temp in °C, pop in percent and note). No writes.

GET /api/v1/alerts/weather is for every signed-in role and returns weather for one city: the farmer's own, or Indore for staff. It is null when the farmer has no saved details or lives outside the three districts, or when the weather service does not answer. Otherwise it has city, now (temp in °C, sky and night) and days, always 7 from today, each with date, high, low, rain (chance in percent) and sky. sky is clear, partly, cloudy, fog, rain or storm.

GET /api/v1/alerts/readiness is manager-only (401 signed out, 403 other roles). It returns e.g. {"items":[{"season":"Rabi","task":"sow"}]}. Each matching season (Rabi or Kharif) appears once with task sow, grow or harvest. An empty list hides the reminder. No farmer details or writes.

For a farmer with fields, GET /api/v1/alerts includes services, a list of eligible equipment codes from seed_drill, harvester and water_pump. This list describes the business fleet. It does not reserve equipment or promise date availability. A pump request uses machine tool and an editable note.

## Government schemes (implemented)

GET /api/v1/me/schemes is for farmers only (401 signed out, 403 other roles, 404 PROFILE_MISSING before the farmer saved their details). It takes no parameters and writes nothing.

```json
{
  "state": "Madhya Pradesh",
  "checked_on": "2026-12-27",
  "items": [
    {
      "key": "pm_kisan",
      "level": "central",
      "open_until": "2031-03-31",
      "site": "https://pmkisan.gov.in/",
      "page": "https://schemes.vikaspedia.in/viewcontent/schemesall/schemes-for-farmers/pradhan-mantri-kisan-samman-nidhi?lgn=en",
      "details": { "title": "Pradhan Mantri Kisan Samman Nidhi", "updated_on": "2026-05-12", "sections": [{ "title": "Eligibility", "lines": ["…"] }] }
    }
  ]
}
```

level is central or state. page is null when the government portal has no page for the scheme, and details is null then or when the portal does not answer. The text in details is plain English from the portal.
