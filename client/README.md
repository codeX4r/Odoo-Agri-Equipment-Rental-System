# Client

The public website and the portals for Dharti Agri Rentals. Sign-in and the farmer, operator and mechanic portals use the [API](../docs/API_CONTRACT.md). So do the public request form, the farmer search, and all manager and owner pages.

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
- `src/savedLanguage.ts` remembers the chosen language on the device.
- `src/api.ts` sends every request. `src/SessionProvider.tsx` keeps the signed-in person and sends everyone else away from a portal. The server checks access again.
- `src/portal/farmer/`, `operator/` and `mechanic/` have one file per page and `LivePortal.tsx` lists their routes. `src/portal/live.ts` loads and saves their records.
- `src/portal/manager/` and `src/portal/owner/` have one file per staff page. `src/portal/StaffPortal.tsx` lists their routes and `menus.ts` their menus.
- `src/portal/farmerMessages.ts` writes the Hindi messages for real bookings and bills. `src/portal/manager/office.ts` has the shapes the office pages load.
- `src/portal/ui.tsx` has the shared parts of staff pages, such as tables, forms and figures. `dashboard.tsx`, `art.tsx`, `pageArt.ts`, `MachinePhoto.tsx` and `icons.ts` have the dashboard parts, moving drawings, machine pictures and menu icons.
- `src/sections/` has the shared header and footer and the landing page sections.
- `src/requestForm.ts` and `src/signInForm.ts` hold the form rules.
- Set `API_URL` when the server runs somewhere other than `http://localhost:4000`.
- When hosting the build, forward `/api` to the server on the same address and send every other path to `index.html`.
- `public/photo-credits.html` lists the source and licence of every photo. Update it when a photo changes.

Read the [design decisions](../docs/DESIGN.md) before adding a section.
