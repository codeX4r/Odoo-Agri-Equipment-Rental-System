# Client

The public website and staff screens for Dharti Agri Rentals. It is a demo: everything shows example data, and nothing is sent to a server.

```text
npm install
npm run dev      # local development
npm run build    # type-check and build into dist/
npm run lint
npm test         # form rules and staff rules
```

- `src/content.ts` holds the Hindi and English text of the public pages, which open in Hindi. Staff pages open in English and write both languages in place with `t('English', 'हिन्दी')`. Names of saved values are in `src/portal/labels.ts`.
- `src/index.css` holds colours, fonts and shadows. `src/motion.ts` holds shared animation values.
- `src/pages/` has one file per page. `src/App.tsx` lists the routes: `/`, `/request`, `/sign-in`, `/portal/manager`, `/portal/owner` and `/portal/:role`.
- `src/portal/manager/` and `src/portal/owner/` have one file per staff page. `src/portal/StaffPortal.tsx` lists their routes and `menus.ts` their menus.
- `src/portal/data.ts` loads the [wireframe demo data](../docs/wireframes/seed-data.json), so the build needs the `docs/` folder. Changes stay in memory and are lost on reload.
- `src/portal/rules.ts` works out queues, conflicts, bills and totals. `src/portal/actions.ts` has the changes staff can make. Both are plain functions covered by tests.
- `src/portal/ui.tsx` has the shared parts of staff pages, such as tables, forms and figures.
- `src/sections/` has the shared header and footer and the landing page sections.
- `src/requestForm.ts` and `src/signInForm.ts` hold the form rules. The request form only shows a demo confirmation.
- Sign-in is not connected to the [API](../docs/API_CONTRACT.md) yet. The demo Manager and Owner buttons open their portals and the others open a placeholder page. Anyone can open these pages; there is no access control yet.
- Send every path to `index.html` when hosting the build, so `/request` opens directly.
- `public/photo-credits.html` lists the source and licence of every photo. Update it when a photo changes.

Read the [design decisions](../docs/DESIGN.md) before adding a section.
