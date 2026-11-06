import {database,now,id} from './server';
import {calendarClient,calendarBusy} from './google';
import {VISITS,slotKeys} from './domain.mjs';
import {recordCheck} from './integration-checks';
export async function calendarEventId(requestId:string){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(requestId));return`cg${Array.from(new Uint8Array(bytes)).map(n=>n.toString(16).padStart(2,'0')).join('')}`;}
export async function syncCalendarBooking(reference:string){
 const db=database(),lease=id('LEASE');
 const claim=await db.prepare('UPDATE booking_operations SET lease_until=?,lease_token=? WHERE booking_id=? AND (lease_until IS NULL OR lease_until<?)').bind(new Date(Date.now()+60000).toISOString(),lease,reference,now()).run();
 if(!claim.meta.changes)return {success:false,pending:true,booking_reference:reference,error:'A calendar operation is already in progress. Reuse the same request rather than creating another booking.'};
 try{
  const booking=await db.prepare('SELECT * FROM bookings WHERE id=?').bind(reference).first<any>();
  const operation=await db.prepare('SELECT * FROM booking_operations WHERE booking_id=? AND lease_token=?').bind(reference,lease).first<any>();
  if(!booking||!operation)throw new Error('Calendar operation is no longer available.');
  const c=await calendarClient(),eventId=booking.calendar_event_id??await calendarEventId(booking.request_id);
  const eventPath=`${c.events}/${encodeURIComponent(eventId)}`;
  let event=await c.call(eventPath,'GET',undefined,true);
  if(event&&event.status!=='cancelled'&&event.extendedProperties?.private?.cedar_grove_booking_id!==reference)throw new Error('Calendar event ownership could not be verified. Staff must review this booking.');
  if(operation.kind==='cancel'){
   if(event&&event.status!=='cancelled')await c.call(`${eventPath}?sendUpdates=none`,'DELETE',undefined,true);
   await db.batch([db.prepare("UPDATE bookings SET status='cancelled',calendar_event_id=?,sync_status='synced',sync_error=NULL,updated_at=? WHERE id=?").bind(eventId,now(),reference),db.prepare('DELETE FROM slots WHERE booking_id=?').bind(reference),db.prepare('DELETE FROM booking_operations WHERE booking_id=? AND lease_token=?').bind(reference,lease),db.prepare("UPDATE jobs SET status='sent',last_error=NULL,updated_at=? WHERE record_id=? AND kind='calendar'").bind(now(),reference)]);
   await recordCheck('google_calendar','ready','Calendar write access verified by a booking cancellation.');
   return {success:true,demo:true,booking_reference:reference,status:'cancelled',calendar_synced:true};
  }
  const start=operation.target_start??booking.start,end=operation.target_end??booking.end;
  const alreadyApplied=event&&event.status!=='cancelled'&&Date.parse(event.start?.dateTime)===Date.parse(start)&&Date.parse(event.end?.dateTime)===Date.parse(end);
  if(!alreadyApplied){
   const busy=await calendarBusy(start,end,event?.id,c);
   if(busy.some((interval:any)=>Date.parse(interval.start)<Date.parse(end)&&Date.parse(interval.end)>Date.parse(start)))throw new Error('The clinic calendar now has a conflicting event. This booking is not confirmed; staff review is required.');
   const body={summary:`Cedar Grove demo · ${booking.patient} · ${VISITS[booking.visit_type]?.label??booking.visit_type}`,description:`Synthetic clinic demonstration. Booking reference ${reference}. No real medical care.`,start:{dateTime:start,timeZone:'America/New_York'},end:{dateTime:end,timeZone:'America/New_York'},extendedProperties:{private:{cedar_grove_booking_id:reference,cedar_grove_demo:'true'}}};
   if(event&&event.status!=='cancelled')event=await c.call(`${eventPath}?sendUpdates=none`,'PATCH',body);
   else event=await c.call(`${c.events}?sendUpdates=none`,'POST',{id:eventId,...body});
  }
  const keys=slotKeys(start,booking.visit_type);
  await db.batch([
   db.prepare("UPDATE bookings SET start=?,end=?,status='confirmed',calendar_event_id=?,sync_status='synced',sync_error=NULL,updated_at=? WHERE id=?").bind(start,end,eventId,now(),reference),
   db.prepare(`DELETE FROM slots WHERE booking_id=? AND id NOT IN (${keys.map(()=>'?').join(',')})`).bind(reference,...keys),
   db.prepare('DELETE FROM booking_operations WHERE booking_id=? AND lease_token=?').bind(reference,lease),
   db.prepare("UPDATE jobs SET status='sent',last_error=NULL,updated_at=? WHERE record_id=? AND kind='calendar'").bind(now(),reference),
  ]);
  await recordCheck('google_calendar','ready','Appointment confirmed in the clinic Google Calendar.');
  return {success:true,demo:true,booking_reference:reference,start,end,calendar_synced:true,calendar_event_id:eventId,price_usd:VISITS[booking.visit_type]?.price,message:'Synthetic demo appointment confirmed in the clinic Google Calendar.'};
 }catch(error){
  const message=error instanceof Error?error.message:'Calendar sync failed.';
  await db.batch([db.prepare("UPDATE bookings SET sync_status='pending',sync_error=?,updated_at=? WHERE id=?").bind(message,now(),reference),db.prepare('UPDATE booking_operations SET lease_until=NULL,lease_token=NULL WHERE booking_id=? AND lease_token=?').bind(reference,lease)]);
  return {success:false,demo:true,pending:true,booking_reference:reference,error:message};
 }
}
