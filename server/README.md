# Dharti server

Express 5, TypeScript, Prisma 7, PostgreSQL on Neon and Redis. Needs Node.js 24.11 or newer.

Staff and farmers can sign in with email and password. Farmers register through `POST /api/v1/auth/register`. Owners add, edit, block and reset staff. Managers and owners keep farmer records, answer requests, book and schedule machines, make bills and lend tools. Mechanics run the workshop. Operators record assigned work and diesel, report breakdowns, see their pay and ask for leave. Farmers ask for machines and approve their work. Owners see the money and pay operators. The [website](../client/README.md) uses this API. See [how authentication works](../docs/AUTH.md) for a walkthrough.

## Setup

```text
cd server
npm install
copy .env.example .env      then fill in the values
npm run db:generate
npm run db:deploy           creates the tables
npm run db:seed             adds demo accounts
npm run redis               only with a local Redis, in its own terminal
npm run dev                 http://localhost:4000/api/v1/health
```

`DATABASE_URL` is the pooled Neon address (host contains `-pooler`). `DIRECT_URL` is the same address without `-pooler`, used only for migrations.

`REDIS_URL` points to Redis, which only counts sign-in and registration attempts. `npm run redis` needs `redis-server` on the PATH and listens on this computer only. While Redis is down, sign-in and registration return 503. People already signed in can keep working. For Upstash, set it to `rediss://default:TOKEN@HOST.upstash.io:6379` and skip `npm run redis`. The token is the same as the REST token. Teammates who share one Redis also share its attempt counters.

## Demo accounts

The seed adds missing accounts using `SEED_PASSWORD` from `.env` (5–128 characters). Rerunning it preserves existing accounts and passwords. Demo users skip the first password change. Farmer registration, password changes and temporary passwords through the API still require 10–128 characters.

The seed also adds 12 machines, 5 seed drills, 10 tools, 3 loans and a subsidy claim. Unless bookings already exist, it adds two scheduled bookings for the demo operator, today and tomorrow, two bookings in the queue and three open requests. When the workshop is empty, it adds 12 service plans, 6 spare parts and 2 open repairs for the demo mechanic.

Use an isolated development database. Production mode refuses to seed demo users, but switching modes does not remove existing accounts. Remove them before deployment.

| Role | Sign in with |
|---|---|
| Owner | owner@dharti.example |
| Manager | manager@dharti.example |
| Operator | operator@dharti.example, operator2 to operator10 |
| Mechanic | mechanic@dharti.example |
| Farmer | farmer@dharti.example |

The seed also adds 3 districts, 12 demo farmers and 13 fields from the [wireframe data](../docs/wireframes/seed-data.json). The farmer account is linked to the first one. Bigha sizes come from [research](../docs/BIGHA.md) and need a local check.

The farmer can manage their own profile and fields. Managers and owners can manage every farmer record.

## Photo storage

Photos go to Cloudflare R2. The public `r2.dev` address can only show photos. Uploading needs an R2 API token with Object Read & Write for one bucket. Fill in the five `R2_` values in `.env`, then run `npm run storage:check`. It uploads a tiny photo, reads it back, opens its public address and deletes it. Without these values, operators cannot upload photos, so they cannot finish jobs.

Farmers can pay bills online in test mode, without real money. It works without any account: our own test page opens. To use Razorpay's test page, put the test keys (`rzp_test_...`) from its dashboard in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Live keys are refused. In production it is off until `TEST_PAYMENTS=on`, because a test payment closes a real bill.

The seed starts with an empty season. For a demo with history, run `npm run db:seed:season` once after it. It adds finished jobs, bills, payments, diesel, repairs and pay since the season began.

For a smaller set, run `npm run db:seed:sample` once. It adds 144 connected rows under 20 new demo farmers (9000000201 to 9000000220): fields, requests, a queue, 8 finished jobs with bills and payments, diesel, 4 tools given out and 7 old dues. It changes no other record. Its photo is a [credited](../client/public/photo-credits.html) one from the website.

## First owner of a live site

Demo accounts are refused in production. After `npm run db:deploy`, make the first owner:

```text
npm run owner:create -- "Full Name" owner@example.com
```

It prints a temporary password once, works only while there is no owner, and the owner then adds everyone else under “Users & roles”.

## Commands

| Command | Use |
|---|---|
| `npm test` | Runs the tests on an in-memory Postgres and a temporary Redis. Needs `redis-server` on the PATH. Never touches the services in `.env`. |
| `npm test -- --project operator` | Runs only the operator tests, which need no Redis |
| `npm run typecheck` | Checks types |
| `npm run db:migrate -- --name what_changed` | Creates and applies a migration after editing `prisma/schema.prisma` |
| `npm run build`, then `npm start` | Runs the compiled server |

When hosting, set `NODE_ENV=production`, `CLIENT_ORIGIN` and `TRUST_PROXY` (number of proxies, often 1). Serve over HTTPS, otherwise browsers drop the session cookie. Several server copies can share the same Redis, so the attempt limits apply across all of them.

## Adding a route

Register it in `src/routes/v1.ts`, so its path starts with `/api/v1`.

Use the appropriate `requireRole` guard from `src/lib/session.ts`. The [workshop routes](../docs/API_CONTRACT.md#mechanic-endpoints-built) require `MECHANIC`. An operator route must also filter with `visibleTo(user)` from `src/lib/work.ts`, because a role alone does not limit them to their own jobs. Wrap each new business POST in `once` from `src/lib/idempotency.ts`, inside its transaction.

[API contract](../docs/API_CONTRACT.md) · [Architecture](../docs/HLD.md)
