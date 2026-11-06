# Cedar Grove Family Clinic — approved demo direction

Fictional US family clinic. Receptionist: Maya. English with an American voice.
Currency: USD. Clinic time zone: America/New_York (daylight saving aware).
All patient data is synthetic. No claim of affiliation with an actual clinic.

## Clinic policies

- Monday–Friday 9 am–6 pm, Saturday 9 am–1 pm, Sunday closed; Eastern time.
- New-patient consultation: 30 minutes, $175 self-pay.
- Returning-patient consultation: 20 minutes, $95 self-pay.
- Annual wellness appointment: 30 minutes, $225 self-pay; tests and additional services excluded.
- Arrive 10 minutes early with photo ID, insurance card if applicable, medication list, and relevant records.
- Cash and major credit/debit cards. Staff must confirm insurance participation, benefits, and individual charges.
- Request changes at least 4 hours ahead. No cancellation charge in this demo.
- Proposed callback target: within 2 business hours during opening hours; otherwise next business day. Never guarantee a deadline.
- Physical address, clinician identities, phone number, and holiday exceptions remain unset. Do not invent these.

## Architecture and integration priority

1. ElevenLabs native agent, knowledge, speech, conversation history, analysis, and telephony features first.
2. Native Google Calendar integration for available suitable scheduling functions on a dedicated demo Google account/calendar.
3. Evaluate native Google Sheets integration availability in the workspace before implementing Sheets API access.
4. Node/TypeScript service only for missing features: caller verification, restricted booking changes, callback queue, retries, event reconciliation, and dashboard API.
5. Native Twilio number integration and human transfer; Twilio Verify or equivalent verification for booking changes.
6. Pushover through supported integration if present; otherwise a backend webhook.

Native Calendar update/delete/list tools must not be exposed unrestricted to a public caller. The connector documentation warns they have account-level access. Verified changes use a backend operation scoped to a single booking. Use a separate demo account with no personal calendar events. Check-then-create does not provide an atomic booking guarantee; validate native capabilities during integration and use an enforced booking service if atomic reservation is missing.

## Dashboard (later build phase)

Authenticated staff dashboard with US dates, USD amounts, Eastern clinic time, and a clear demo badge.

- Overview: calls, booking conversions, completed bookings, unresolved callback requests, escalation rate, mean call duration, tool errors, response latency where available, and last sync time.
- Calls: timestamp, intent, outcome, duration, transcript/summary when retained, tool outcomes, and evaluation results.
- Appointments: upcoming bookings, provider/calendar, booking reference, and status; changes require verification/authorization.
- Follow-up inbox: New / Assigned / Contacted / Resolved, callback details, owner, preferred callback window, notes, and overdue reminders.
- Integrations: connected / not connected / degraded, recent errors, and retry queue.
- Test results: expected behavior and pass/fail evidence for booking, FAQ, clinical boundaries, and fallback.

Metric definitions: booking conversion = calls with a successful booking / calls with booking intent; escalation rate = calls routed to human handling / completed calls. Show denominators and unknown values. Reconcile calendar events and conversation/tool outcomes; extraction alone is not proof a booking occurred. Seeded sample data is labelled and excluded from live metrics. Backend secrets never go to browser code.

## Delivery order and current scope

1. ElevenLabs foundation: create Maya, attach clinic knowledge and reception instructions, verify saved configuration. Keep unavailable actions explicitly unavailable. Prepare conversation rehearsal before adding live integrations.
2. Native Calendar and supported Sheets connection; restricted backend operations and persistent callback queue.
3. Dashboard and staff notifications, retry worker, post-call webhook ingestion, and reconciliation.
4. Native Twilio connection, verified appointment changes, and human transfer testing.
5. End-to-end rehearsal and presentation links.

Required later: dedicated Google authorization, Twilio demo number and staff transfer number, Pushover destination credentials, and hosting choice. Never request secrets in chat. No real patient data or live clinic traffic during demo setup.
