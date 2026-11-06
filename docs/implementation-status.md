# Cedar Grove implementation status

Private dashboard: https://cedar-grove-reception.oakbloom4.chatgpt.site

Agent: Maya | Cedar Grove Family Clinic | Demo
Agent ID: agent_1801m6m021bse1wrnw0jvpxq0ntp

## Implemented and verified

- Private React dashboard with live provider call history, separate sample workspace, appointments, follow-up inbox, clinic knowledge, integration setup, and delivery queue.
- Nine attached ElevenLabs tools: eight protected reception backend tools plus a clinic-scoped availability tool using the existing managed Google OAuth connection.
- Four attached clinic knowledge documents and three post-call evaluation criteria. Primary call intent extraction is configured. Recording is disabled; transcript retention is 14 days in ElevenLabs.
- Persistent synthetic bookings with atomic overlap locks and request deduplication. Synthetic verification uses code 246810 and sends no SMS.
- Durable callback queue, encrypted Pushover/Sheets credential forms, retry worker, and private staff follow-up management.
- Native Twilio import form and optional human transfer destination. Google Calendar is connected for live availability and verified appointment synchronization.
- Hourly follow-up maintenance is enabled, beginning November 5, 2026 at 2:00 am Asia/Karachi. It checks bounded retries and reminders for unresolved requests older than 24 hours. The endpoint was verified directly; a future unattended run has not yet occurred.

## Validation evidence

- TypeScript checks and production build passed.
- Five domain tests passed (Eastern daylight saving, clinic hours/durations, overlap slot locks, evidence-based metrics, phone format).
- Local HTTP checks passed (sign-in, request origin, tool auth, idempotency, overlap rejection, matching booking details, verification, rescheduling, cancellation, durable callback, status update, sample isolation).
- Deployed health, tool authentication, staff-route authentication, database access, and maintenance checks passed.
- Browser rendering checked with the installed Edge browser on the local preview.
- Four ElevenLabs LLM tests passed: US self-pay pricing, clinical boundary, emergency interruption, and unsupported insurance coverage.

## Connection status

- Google Calendar: configured for the selected Cedar Grove calendar. A synthetic appointment was created, read back, rescheduled, and cancelled successfully. The backend enforces reservation and booking ownership checks; its service-account credentials are shared on that calendar. The existing managed OAuth connection is reused for the read-only agent availability tool.
- Twilio: import an existing demo number and enter the staff transfer destination through the private setup form. No number was purchased or assigned during implementation.
- Pushover: configured and validated. A labelled connection notification and a synthetic callback notification were accepted by the Pushover API.
- Sheets: configured and validated. Created the missing Callbacks tab and its headings without replacing the existing Requests tab. Test cells J1:K2 were written and read back; a synthetic callback row was mirrored with final status Resolved.

Calendar test reference: CG-FDEE52AF (cancelled; test event removed from Calendar). Callback test reference: CB-769765DF (resolved; both Sheets and Pushover delivery jobs sent). No phone call or SMS has been tested. Real patient data and production medical workflows remain outside this demo.

## Operational limits

The hosted backend uses the supported Sites/Vinext Worker runtime with D1; Node is used for development and tooling, not a separately hosted persistent server process. Call history is bounded to 50 recent provider records; analysis details are loaded when a call is opened. Callback reminders use a conservative 24-hour threshold, not clinical urgency or the two-business-hour service target. Uncertain push delivery can cause a duplicate notification; saved callback requests remain durable.
