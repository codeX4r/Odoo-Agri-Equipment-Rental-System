# Dharti server

Express 5, TypeScript, Prisma 7, PostgreSQL on Neon and Redis. Needs Node.js 24.11 or newer.

Staff and farmers can sign in with email and password. Farmers register through `POST /api/v1/auth/register`. No endpoint creates staff. Owners can edit, block and reset existing staff. The web client, farmer profiles, bookings, jobs and bills are planned. See [how authentication works](../docs/AUTH.md) for a walkthrough.

## Setup

```text
cd server
npm install
copy .env.example .env      then fill in the values
npm run db:generate
npm run db:deploy           creates the tables
npm run db:seed             adds demo accounts
npm run redis               only with a local Redis, in its own terminal
npm run dev                 http://localhost:4000/health
```

`DATABASE_URL` is the pooled Neon address (host contains `-pooler`). `DIRECT_URL` is the same address without `-pooler`, used only for migrations.

`REDIS_URL` points to Redis, which only counts sign-in and registration attempts. `npm run redis` needs `redis-server` on the PATH and listens on this computer only. While Redis is down, sign-in and registration return 503. People already signed in can keep working. For Upstash, set it to `rediss://default:TOKEN@HOST.upstash.io:6379` and skip `npm run redis`. The token is the same as the REST token. Teammates who share one Redis also share its attempt counters.

## Demo accounts

The seed adds missing accounts using `SEED_PASSWORD` from `.env` (5–128 characters). Rerunning it preserves existing accounts and passwords. Demo users skip the first password change. Farmer registration, password changes and temporary passwords through the API still require 10–128 characters.

Use an isolated development database. Production mode refuses to seed demo users, but switching modes does not remove existing accounts. Remove them before deployment.

| Role | Sign in with |
|---|---|
| Owner | owner@dharti.example |
| Manager | manager@dharti.example |
| Operator | operator@dharti.example |
| Mechanic | mechanic@dharti.example |
| Farmer | farmer@dharti.example |

The farmer can sign in, view their own account, change their password and sign out. The staff endpoints exclude farmers.

## Commands

| Command | Use |
|---|---|
| `npm test` | Runs the tests on an in-memory Postgres and a temporary Redis. Needs `redis-server` on the PATH. Never touches the services in `.env`. |
| `npm run typecheck` | Checks types |
| `npm run db:migrate -- --name what_changed` | Creates and applies a migration after editing `prisma/schema.prisma` |
| `npm run build`, then `npm start` | Runs the compiled server |

When hosting, set `NODE_ENV=production`, `CLIENT_ORIGIN` and `TRUST_PROXY` (number of proxies, often 1). Serve over HTTPS, otherwise browsers drop the session cookie. Several server copies can share the same Redis, so the attempt limits apply across all of them.

## Adding a route

Use the appropriate `requireRole` guard from `src/lib/session.ts`. The [workshop routes](../docs/API_CONTRACT.md#mechanic-endpoints-built) require `MECHANIC`. Start with a service plan and add spare parts before recording usage. An operator route must also filter by the signed-in operator, because a role alone does not limit them to their own jobs.

[API contract](../docs/API_CONTRACT.md) · [Architecture](../docs/HLD.md)
