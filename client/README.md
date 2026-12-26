# Client

The public website and the portals for Dharti Agri Rentals. Sign-in and the farmer, operator and mechanic portals use the [API](../docs/API_CONTRACT.md). So do the manager pages "Farmers & fields", "Diesel" and "Leave & disputes", the owner pages "Users & roles" and "Diesel & expenses", the bigha sizes on "Rates & districts", and the farmer search in the header. The other manager and owner pages, the standard rates and the season costs show example data.

Start the [server](../server/README.md) first with `npm run dev` in `server/`. Then, here:

```text
npm install
npm run dev      # http://localhost:5173, forwards /api to http://localhost:4000
npm run build    # type-check and build into dist/
npm run lint
npm test         # form rules and staff rules
```

- `src/content.ts` holds the Hindi and English text of the public pages, which open in Hindi. Staff pages open in English and write both languages in place with `t('English', 'हिन्दी')`. Names of saved values are in `src/portal/labels.ts`.
- `src/index.css` holds colours, fonts and shadows. `src/motion.ts` holds shared animation values.
- `src/pages/` has one file per page. `src/App.tsx` lists the routes: `/`, `/request`, `/sign-in`, `/password` and one portal per role under `/portal/`.
- `src/api.ts` sends every request. `src/SessionProvider.tsx` keeps the signed-in person and sends everyone else away from a portal. The server checks access again.
- `src/portal/farmer/`, `operator/` and `mechanic/` have one file per page and `LivePortal.tsx` lists their routes. `src/portal/live.ts` loads and saves their records.
- `src/portal/manager/` and `src/portal/owner/` have one file per staff page. `src/portal/StaffPortal.tsx` lists their routes and `menus.ts` their menus.
- `src/portal/data.ts` loads the [wireframe demo data](../docs/wireframes/seed-data.json), so the build needs the `docs/` folder. Only the example pages use it. Their changes stay in memory and are lost on reload.
- `src/portal/rules.ts` works out queues, conflicts, bills and totals. `src/portal/actions.ts` has the changes staff can make. Both are plain functions covered by tests.
- `src/portal/ui.tsx` has the shared parts of staff pages, such as tables, forms and figures.
- `src/sections/` has the shared header and footer and the landing page sections.
- `src/requestForm.ts` and `src/signInForm.ts` hold the form rules. The request form only shows a demo confirmation.
- Set `API_URL` when the server runs somewhere other than `http://localhost:4000`.
- When hosting the build, forward `/api` to the server on the same address and send every other path to `index.html`.
- `public/photo-credits.html` lists the source and licence of every photo. Update it when a photo changes.

Read the [design decisions](../docs/DESIGN.md) before adding a section.
