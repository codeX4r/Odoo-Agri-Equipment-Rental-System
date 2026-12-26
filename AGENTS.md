# Project context across sessions

Start each session by reading [the project summary](docs/SUMMARY.md) and [the product requirements](docs/PRD.md). Check the working tree for changes before continuing earlier work. Use the linked design documents for details and verify implementation against the files in `server/` and `client/`.

Dharti Agri Rentals plans to use Odoo and PostgreSQL with an offline operator client. The [role rules](docs/PRD.md#role-permissions) and [offline work and missed-call requirements](docs/HLD.md#required-p0-integrations) capture decisions from earlier sessions.

When a decision, implementation milestone or open question changes, update the relevant document below in the same session. Record what was verified and any remaining work when handing off unfinished changes. Keep credentials, private farmer data and chat transcripts out of these notes.

# Keep documentation current

Before finishing a code change, review its impact on the documentation and update affected files in the same change.

- `docs/SUMMARY.md` covers the problem, solution and main features.
- `docs/PRD.md` covers user workflows, requirements, priorities and acceptance criteria.
- `docs/HLD.md` covers architecture, modules and integrations.
- `docs/LLD.md` covers data models, state transitions and business rules.
- `docs/API_CONTRACT.md` covers endpoints, permissions, payloads, errors and examples.

Keep planned behavior clearly distinct from implemented behavior. Check changed examples against the code and verify links. Leave unaffected documents alone.
