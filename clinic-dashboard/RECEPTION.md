# Cedar Grove reception demo

Maya is a real ElevenLabs agent serving a fictional US clinic. Clinic time uses America/New_York; prices use USD. Use synthetic patient details only.

## Runtime

React dashboard and TypeScript server routes use the supported Sites/Vinext runtime. Hosted server routes run on Cloudflare Workers with a persistent D1 database; Node is used for tooling, development, tests, and SDK setup. This is not a separately hosted long-running Node process. The private Sites authentication boundary protects staff pages and service endpoints.

## Working flows

- Start a browser voice session from the dashboard (microphone permission required).
- Save a synthetic appointment, return the same booking for a retried request, and reject overlapping times using unique 10-minute database locks in atomic D1 batches.
- Verify, reschedule, and cancel synthetic appointments through Maya. Presenter code 246810 is deliberately a simulation; no SMS is sent. Do not use this verification scheme for real patients.
- Save callback details and persistent outbox jobs before attempting delivery. Staff can assign, contact, add notes, and resolve requests.
- Pushover and Google Sheets setup forms encrypt credentials with AES-GCM; the encryption key is a hosted runtime secret. Pushover setup validates credentials. A test push requires its own explicit button.
- Read real ElevenLabs call history; load transcripts and analysis on demand. Data is bounded and metrics show denominators. Sample workspace fixtures are never persisted as real calls or included in live metrics.
- Native Twilio import and approved transfer destination can be configured from the private setup form. This imports an existing number, makes no purchase, and does not reassign a number owned by another agent.

## Native integrations

Google Calendar and Twilio are available natively in the ElevenLabs account. Google Calendar requires the user to complete native OAuth in ElevenLabs. Google Sheets and Pushover are not in this workspace's native integration catalog, so server adapters provide them.

The managed Google OAuth connection is reused by a read-only agent availability tool pinned to the clinic calendar. Booking creation, rescheduling, and cancellation go through the backend using the dedicated service account shared on that same calendar. Native integration-connection creation was unavailable for this account, so the availability tool uses the supported managed-auth webhook binding. No raw OAuth token is copied into the backend.

When GOOGLE_CALENDAR_ID is set, availability checks include Google Calendar and bookings remain pending until Google confirms the write. Deterministic event IDs prevent duplicate events on retries. Database locks retain old and new slots while rescheduling is uncertain. Calendar events must carry the matching private booking reference before the backend changes them. Do not expose unrestricted Calendar list/update/delete tools to public callers. External calendar edits can still race a check-and-create operation; use the reception service as the booking writer.

Share the selected clinic calendar with the service-account email and grant Make changes to events. Its Google Cloud project must have both Calendar and Sheets APIs enabled. The private Integrations verification action checks actual provider access and reports actionable errors. It never returns the private key or access token. Labelled spreadsheet tests use cells J1:K2, outside the callback data columns.

For Sheets, create a Callbacks tab with headers ID, Created, Name, Phone, Question, Preferred time, Status, Owner. Enable the Sheets API, share only the demo sheet with a dedicated service account, and enter its details in the private setup form. Stable per-request row allocation makes retries idempotent.

## Delivery maintenance

POST /api/maintenance processes due outbox jobs and creates one overdue callback reminder per request per day after 24 hours. It relies on the owner-private Sites dispatch boundary. Unattended callers must obtain the existing service-access token through Sites and send it in OAI-Sites-Authorization; do not store that token in instructions or source. Browser-origin requests must be same-origin. Do not make the Site public without replacing this service authorization boundary.

Retries use a two-minute lease and bounded exponential backoff, capped at eight attempts until a staff retry. Push notification delivery is at-least-once; an uncertain network response can cause a duplicate push. Requests are never deleted by delivery failure. Calendar facts, provider connection state, and staff messages must not be fabricated.

## Validation

- node --test tests/domain.test.mjs
- npx tsc --noEmit
- Local D1 migration per starter README; npm run dev; node tests/http-smoke.mjs
- Build and publish using the Sites skill workflow.

The HTTP smoke test uses only synthetic local records and checks sign-in, origin checks, tool auth, idempotency, overlap rejection, verification, booking changes, callback persistence, and separate sample metrics. Do not point it at a real patient system.

No production medical-data, emergency dispatch, insurance eligibility, billing, or live SMS verification is claimed.
