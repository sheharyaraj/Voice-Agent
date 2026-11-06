# Cedar Grove Reception

Maya is an ElevenLabs voice receptionist for a fictional US clinic. The project includes a staff dashboard, appointment management, callback tracking, and Google Calendar, Google Sheets, and Pushover adapters. Use synthetic patient details for demonstrations.

## Source layout

- `clinic-dashboard/`: React dashboard, TypeScript API routes, database schema and migrations, and reusable tests.
- `elevenlabs/system-prompt.md`: agent instructions.
- `elevenlabs/knowledge/`: authored clinic knowledge documents.
- `docs/`: implementation plan and status.

ElevenLabs hosts the conversational agent. The dashboard and backend run together on the Sites/Vinext Cloudflare Workers runtime with a D1 database. Google Calendar stores appointment events; Sheets mirrors callbacks; Pushover alerts staff. See [runtime and integration details](clinic-dashboard/RECEPTION.md) and [development tooling](clinic-dashboard/README.md).

## Local setup

Requires Node.js 22.13 or later.

```sh
cd clinic-dashboard
npm ci
```

Copy `.env.example` to `.env.local` and configure local credentials. Apply the local database migrations using the development instructions, then run `npm run dev`. Configure provider credentials through the private dashboard. Never commit credentials or export the hosted database into this repository.

```sh
node --test tests/domain.test.mjs
npx tsc --noEmit
```

The HTTP smoke test in `tests/http-smoke.mjs` requires a local running server and migrated local database. It creates synthetic records; review its configuration before running it.

## Deployment

The existing Sites binding manifest is in `clinic-dashboard/.openai/hosting.json`. Publishing source to GitHub does not deploy it, copy runtime secrets, provision a new database, or update the ElevenLabs agent. Agent prompt and knowledge changes must also be applied to ElevenLabs.

Local dependencies, environment files, generated builds, browser QA state, test output, and setup snapshots are ignored. The previous Sites Git history and one-off setup scripts are preserved only in the ignored `.local/` folder.

This demonstration uses simulated appointment verification and is not configured for real patient data. See `clinic-dashboard/RECEPTION.md` for limitations.
