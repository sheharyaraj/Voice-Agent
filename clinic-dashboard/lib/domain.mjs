export const CLINIC_TIME_ZONE = 'America/New_York';
/** @type {Record<string, {label:string,minutes:number,price:number}>} */
export const VISITS = {
  new_patient: { label: 'New patient consultation', minutes: 30, price: 175 },
  follow_up: { label: 'Follow-up consultation', minutes: 20, price: 95 },
  wellness: { label: 'Annual wellness visit', minutes: 30, price: 225 },
};
export function clinicParts(value) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: CLINIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(value));
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}
export function validSlot(start, type, now = Date.now()) {
  const visit = VISITS[type];
  if (!visit || typeof start !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(start)) return false;
  const n = Date.parse(start);
  if (!Number.isFinite(n) || n <= now || n > now + 90 * 86400000 || n % 600000 !== 0) return false;
  const p = clinicParts(start), end = clinicParts(n + visit.minutes * 60000);
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  const closing = p.weekday === 'Sat' ? 13 * 60 : 18 * 60;
  return p.weekday !== 'Sun' && minutes >= 540 && minutes + visit.minutes <= closing && p.day === end.day;
}
export function slotKeys(start, type) {
  return Array.from({ length: VISITS[type].minutes / 10 }, (_, i) => new Date(Date.parse(start) + i * 600000).toISOString());
}
export function phone(value) {
  const normalized = String(value ?? '').replace(/[\s().-]/g, '');
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) throw new Error('Use a phone number with country code, such as +12025550142.');
  return normalized;
}
export function metrics(calls, bookings, callbacks, events = []) {
  const completed = calls.filter(c => ['done', 'failed', 'completed'].includes(c.status));
  const bookingCalls = completed.filter(c => c.intent === 'booking');
  const bookedCalls = new Set(bookings.filter(b => b.conversation_id).map(b => b.conversation_id));
  const conversions = bookingCalls.filter(c => bookedCalls.has(c.id)).length;
  const escalations = completed.filter(c => callbacks.some(r => r.conversation_id === c.id) || c.outcome === 'escalated').length;
  const durations = completed.map(c => c.duration).filter(n => typeof n === 'number' && Number.isFinite(n));
  return { calls: calls.length, bookings: bookings.filter(b => b.status === 'confirmed').length,
    openCallbacks: callbacks.filter(c => c.status !== 'Resolved').length,
    conversion: bookingCalls.length ? conversions / bookingCalls.length : null, conversionNumerator: conversions, conversionDenominator: bookingCalls.length,
    escalation: completed.length ? escalations / completed.length : null, escalationNumerator: escalations, escalationDenominator: completed.length,
    avgDuration: durations.length ? durations.reduce((a,b) => a+b, 0) / durations.length : null,
    toolErrors: events.filter(e => !e.success).length, completed: completed.length,
  };
}
export function sampleData(now = Date.now()) {
  const names = ['Olivia Bennett', 'James Wilson', 'Emma Parker', 'Noah Mitchell', 'Sophia Reed', 'Lucas Carter'];
  const calls = names.map((patient, i) => ({ id: `sample-call-${i}`, patient, startedAt: new Date(now - (i * 37 + 12) * 60000).toISOString(), status: 'done', duration: [142, 98, 176, 83, 210, 125][i], intent: ['booking','faq','booking','callback','booking','faq'][i], outcome: ['booked','answered','booked','escalated','booked','answered'][i], summary: ['Booked a new patient consultation.','Asked about opening hours and self-pay fees.','Scheduled a routine follow-up.','Requested staff confirmation of insurance participation.','Booked an annual wellness appointment.','Asked what to bring to the first visit.'][i], transcript: [], sample: true }));
  const bookings = [0,2,4].map((i,j) => ({ id: `CG-SAMPLE-${j+1}`, patient: names[i], phone: '+12025550142', visit_type: ['new_patient','follow_up','wellness'][j], start: new Date(now + (j+1)*86400000).toISOString(), end: new Date(now + (j+1)*86400000+1800000).toISOString(), status: 'confirmed', conversation_id: calls[i].id, sample: true }));
  const callbacks = [{id:'CB-SAMPLE-1',patient:names[3],phone:'+12025550142',question:'Please confirm whether my insurance plan is accepted before I book.',preferred_time:'Tomorrow morning, Eastern time',status:'New',owner:'Unassigned',notes:'',created_at:new Date(now-900000).toISOString(),conversation_id:calls[3].id,sample:true}];
  return { calls, bookings, callbacks, events: [], sample: true };
}
