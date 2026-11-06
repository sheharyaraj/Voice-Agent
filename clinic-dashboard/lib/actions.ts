import { database, now, id, clean } from './server';
import { VISITS, validSlot, slotKeys, clinicParts, phone } from './domain.mjs';
import { notifyStaff, appendSheet } from './providers';
import {calendarEnabled,calendarBusy} from './google';
import {syncCalendarBooking} from './calendar-sync';

export async function available(date: string,type:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Object.hasOwn(VISITS,type)) throw new Error('Choose a valid date and visit type.');
  const rows=await database().prepare('SELECT id FROM slots').all<{id:string}>();
  const busy=new Set(rows.results.map(r=>r.id));
  const remote=calendarEnabled()?await calendarBusy(`${date}T00:00:00Z`,new Date(Date.parse(`${date}T00:00:00Z`)+48*3600000).toISOString()):[];
  const starts=[];
  for(let n=Date.parse(`${date}T00:00:00Z`);n<Date.parse(`${date}T00:00:00Z`)+48*3600000;n+=600000) {
    const iso=new Date(n).toISOString(),p=clinicParts(iso);
    const end=n+VISITS[type].minutes*60000;
    if(`${p.year}-${p.month}-${p.day}`===date && validSlot(iso,type) && slotKeys(iso,type).every((s:string)=>!busy.has(s))&&!remote.some((r:any)=>Date.parse(r.start)<end&&Date.parse(r.end)>n)) starts.push(iso);
  }
  return {success:true,demo:true,time_zone:'America/New_York',slots:starts,calendar_checked:calendarEnabled(),message:calendarEnabled()?'Demo availability checked against the clinic Google Calendar and local reservations.':'Synthetic demo availability; calendar integration is not enabled.'};
}
async function verified(bookingId:string,token:string) {
  const proof=await database().prepare('SELECT * FROM verification WHERE id=? AND booking_id=? AND verified=1 AND expires_at>?').bind(token,bookingId,now()).first();
  if(!proof) throw new Error('Verify this demo booking before changing it.');
}
export async function processJobs(recordId?:string) {
  const db=database();
  const rows=await db.prepare(`SELECT * FROM jobs WHERE status='pending' AND next_attempt<=? AND attempts<8 ${recordId?'AND record_id=?':''} ORDER BY next_attempt LIMIT 10`).bind(...(recordId?[now(),recordId]:[now()])).all<any>();
  const results=[];
  for(const job of rows.results) {
    const lease=new Date(Date.now()+120000).toISOString();
    const claim=await db.prepare("UPDATE jobs SET next_attempt=? WHERE id=? AND status='pending' AND next_attempt=?").bind(lease,job.id,job.next_attempt).run();
    if(!claim.meta.changes) continue;
    try {
      if(job.kind==='calendar'){
       const result=await syncCalendarBooking(job.record_id);
       if(!result.success)throw new Error(result.error);
      }else{
       const record=await db.prepare('SELECT * FROM callbacks WHERE id=?').bind(job.record_id).first<any>();
       if (!record) throw new Error('Callback record missing.');
       if(job.kind==='pushover') await notifyStaff(record.id);
       else if(job.kind==='sheets') {
        await db.prepare('INSERT OR IGNORE INTO sheet_rows (record_id) VALUES (?)').bind(record.id).run();
        const row=await db.prepare('SELECT row FROM sheet_rows WHERE record_id=?').bind(record.id).first<{row:number}>();
        await appendSheet(String(row!.row+1),[record.id,record.created_at,record.patient,record.phone,record.question,record.preferred_time,record.status,record.owner]);
       }else throw new Error('Unsupported delivery destination.');
      }
      await db.prepare("UPDATE jobs SET status='sent',attempts=attempts+1,last_error=NULL,updated_at=? WHERE id=?").bind(now(),job.id).run();
      results.push({id:job.id,status:'sent'});
    } catch(error) {
      const wait=Math.min(3600000,30000*2**job.attempts);
      await db.prepare('UPDATE jobs SET attempts=attempts+1,next_attempt=?,last_error=?,updated_at=? WHERE id=?').bind(new Date(Date.now()+wait).toISOString(),error instanceof Error?error.message:'Delivery failed',now(),job.id).run();
      results.push({id:job.id,status:'pending'});
    }
  }
  return results;
}
export async function action(name:string,p:any,staffAccess=false) {
  const db=database();
  const conversation=clean(p.conversation_id,100)||null;
  if(name==='get_clinic_status')return {success:true,demo:true,current_time_utc:now(),time_zone:'America/New_York',hours:'Monday-Friday 9 am-6 pm; Saturday 9 am-1 pm; Sunday closed',booking_mode:calendarEnabled()?'clinic Google Calendar with persistent reception records; synthetic patients only':'synthetic reception database',calendar_enabled:calendarEnabled(),verification:'Synthetic demo code 246810; no SMS sent',human_handoff:'Save a callback request; live phone transfer only if a transfer tool is configured.'};
  if(name==='get_available_slots') return available(clean(p.date),clean(p.visit_type));
  if(name==='create_appointment') {
    const requestId=clean(p.request_id,120), patient=clean(p.patient,100),contact=phone(p.phone),type=clean(p.visit_type), start=clean(p.start);
    if(!requestId||!patient||p.confirmed!==true||p.synthetic_data!==true) throw new Error('Use synthetic details and explicitly confirm the booking first.');
    const existing=await db.prepare('SELECT * FROM bookings WHERE request_id=?').bind(requestId).first<any>();
    if(existing) {
      if(existing.patient!==patient||existing.phone!==contact||Date.parse(existing.start)!==Date.parse(start)||existing.visit_type!==type) throw new Error('This request ID was already used for different details.');
      if(existing.status==='cancelled')throw new Error('This booking was cancelled. A new confirmed request is required to book again.');
      if(existing.sync_status==='pending')return syncCalendarBooking(existing.id);
      return {success:true,demo:true,booking_reference:existing.id,start:existing.start,end:existing.end,replayed:true,calendar_synced:existing.sync_status==='synced'};
    }
    if(!validSlot(start,type)) throw new Error('That appointment is outside available clinic hours or the booking window.');
    const reference=id('CG'),end=new Date(Date.parse(start)+VISITS[type].minutes*60000).toISOString();
    try {
      await db.batch([
        db.prepare('INSERT INTO bookings (id,request_id,patient,phone,email,visit_type,start,end,status,conversation_id,created_at,updated_at,sync_status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(reference,requestId,patient,contact,clean(p.email,200)||null,type,new Date(start).toISOString(),end,calendarEnabled()?'pending_calendar':'confirmed',conversation,now(),now(),calendarEnabled()?'pending':'local'),
        ...slotKeys(start,type).map((s:string)=>db.prepare('INSERT INTO slots (id,booking_id) VALUES (?,?)').bind(s,reference)),
        ...(calendarEnabled()?[
          db.prepare("INSERT INTO booking_operations (booking_id,kind,target_start,target_end,created_at) VALUES (?,'create',?,?,?)").bind(reference,new Date(start).toISOString(),end,now()),
          db.prepare("INSERT INTO jobs (id,kind,record_id,status,attempts,next_attempt,updated_at) VALUES (?,'calendar',?,'pending',0,?,?)").bind(`CALENDAR-${reference}`,reference,now(),now()),
        ]:[]),
      ]);
    } catch {
      const replay=await db.prepare('SELECT * FROM bookings WHERE request_id=?').bind(requestId).first<any>();
      if(replay&&replay.patient===patient&&replay.phone===contact&&replay.start===new Date(start).toISOString()&&replay.visit_type===type){if(replay.sync_status==='pending')return syncCalendarBooking(replay.id);return {success:true,demo:true,booking_reference:replay.id,start:replay.start,end:replay.end,replayed:true,calendar_synced:replay.sync_status==='synced'};}
      throw new Error('That slot was just taken. Please check availability again.');
    }
    if(calendarEnabled())return syncCalendarBooking(reference);
    return {success:true,demo:true,booking_reference:reference,start:new Date(start).toISOString(),end,price_usd:VISITS[type].price,calendar_synced:false,message:'Demo booking saved in the reception database only.'};
  }
  if(name==='start_booking_verification') {
    const booking=await db.prepare("SELECT id,phone FROM bookings WHERE id=? AND status='confirmed'").bind(clean(p.booking_reference)).first<any>();
    if(!booking || booking.phone!==phone(p.phone)) throw new Error('Booking details could not be verified.');
    const token=id('VERIFY');
    await db.prepare('INSERT INTO verification (id,booking_id,expires_at,attempts,verified) VALUES (?,?,?,0,0)').bind(token,booking.id,new Date(Date.now()+300000).toISOString()).run();
    return {success:true,demo:true,verification_id:token,message:'No SMS was sent. This synthetic demo uses code 246810, shown in the demo workspace. Ask the presenter to provide that code.'};
  }
  if(name==='verify_booking_access') {
    const challenge=await db.prepare('SELECT * FROM verification WHERE id=? AND expires_at>? AND attempts<5').bind(clean(p.verification_id),now()).first<any>();
    if(!challenge) throw new Error('Verification expired or too many attempts.');
    const result=await db.prepare('UPDATE verification SET attempts=attempts+1,verified=? WHERE id=? AND attempts<5 AND expires_at>?').bind(p.code==='246810'?1:0,challenge.id,now()).run();
    if(!result.meta.changes||p.code!=='246810') throw new Error('Incorrect demonstration code.');
    return {success:true,demo:true,verification_token:challenge.id};
  }
  if(name==='cancel_appointment'||name==='reschedule_appointment') {
    const reference=clean(p.booking_reference);
    if(!staffAccess) await verified(reference,clean(p.verification_token));
    if(p.confirmed!==true) throw new Error('Explicit confirmation is required.');
    const booking=await db.prepare('SELECT * FROM bookings WHERE id=?').bind(reference).first<any>();
    if(!booking) throw new Error('Demo booking not found.');
    const pending=await db.prepare('SELECT kind FROM booking_operations WHERE booking_id=?').bind(reference).first<any>();
    if(pending){if(pending.kind===(name==='cancel_appointment'?'cancel':'reschedule'))return syncCalendarBooking(reference);throw new Error('A calendar change is pending for this booking. Complete that operation before requesting another change.');}
    if(calendarEnabled()&&(name==='reschedule_appointment'||booking.calendar_event_id)){
     if(booking.status!=='confirmed')throw new Error('Only confirmed appointments can be changed.');
     const kind=name==='cancel_appointment'?'cancel':'reschedule';
     const start=kind==='reschedule'?clean(p.start):booking.start;
     if(kind==='reschedule'&&!validSlot(start,booking.visit_type))throw new Error('Choose an available time within clinic hours.');
     const end=kind==='reschedule'?new Date(Date.parse(start)+VISITS[booking.visit_type].minutes*60000).toISOString():booking.end;
     const current=await db.prepare('SELECT id FROM slots WHERE booking_id=?').bind(reference).all<{id:string}>();
     const existingKeys=new Set(current.results.map(r=>r.id));
     const extra=kind==='reschedule'?slotKeys(start,booking.visit_type).filter((key:string)=>!existingKeys.has(key)):[];
     try{await db.batch([
      db.prepare('INSERT INTO booking_operations (booking_id,kind,target_start,target_end,created_at) VALUES (?,?,?,?,?)').bind(reference,kind,new Date(start).toISOString(),end,now()),
      ...extra.map((key:string)=>db.prepare('INSERT INTO slots (id,booking_id) VALUES (?,?)').bind(key,reference)),
      db.prepare("UPDATE bookings SET status=?,sync_status='pending',sync_error=NULL,updated_at=? WHERE id=?").bind(kind==='cancel'?'pending_cancel':'pending_reschedule',now(),reference),
      db.prepare("INSERT INTO jobs (id,kind,record_id,status,attempts,next_attempt,updated_at) VALUES (?,'calendar',?,'pending',0,?,?) ON CONFLICT(id) DO UPDATE SET status='pending',attempts=0,next_attempt=excluded.next_attempt,updated_at=excluded.updated_at").bind(`CALENDAR-${reference}`,reference,now(),now()),
     ]);}catch{throw new Error('That slot is reserved or another change is in progress. Your original booking has not been changed.');}
     return syncCalendarBooking(reference);
    }
    if(name==='cancel_appointment') {
      await db.batch([db.prepare("UPDATE bookings SET status='cancelled',updated_at=? WHERE id=?").bind(now(),reference),db.prepare('DELETE FROM slots WHERE booking_id=?').bind(reference)]);
      return {success:true,demo:true,booking_reference:reference,status:'cancelled'};
    }
    if(booking.status!=='confirmed') throw new Error('Only confirmed appointments can be rescheduled.');
    const start=clean(p.start);
    if(!validSlot(start,booking.visit_type)) throw new Error('Choose an available time within clinic hours.');
    const end=new Date(Date.parse(start)+VISITS[booking.visit_type].minutes*60000).toISOString();
    try {
      await db.batch([db.prepare('DELETE FROM slots WHERE booking_id=?').bind(reference),...slotKeys(start,booking.visit_type).map((s:string)=>db.prepare('INSERT INTO slots (id,booking_id) VALUES (?,?)').bind(s,reference)),db.prepare('UPDATE bookings SET start=?,end=?,updated_at=? WHERE id=?').bind(new Date(start).toISOString(),end,now(),reference)]);
    } catch {throw new Error('That slot is unavailable. Your original appointment is unchanged.');}
    return {success:true,demo:true,booking_reference:reference,start:new Date(start).toISOString(),end};
  }
  if(name==='create_callback_request') {
    const requestId=clean(p.request_id,120),patient=clean(p.patient,100),contact=phone(p.phone),question=clean(p.question,1000),preferred=clean(p.preferred_time,200);
    if(!requestId||!patient||!question||!preferred||p.consent!==true||p.synthetic_data!==true) throw new Error('Confirm consent and use synthetic contact details, a brief question, and preferred callback time.');
    const existing=await db.prepare('SELECT id,patient,phone,question FROM callbacks WHERE request_id=?').bind(requestId).first<any>();
    if(existing) {
      if(existing.patient!==patient||existing.phone!==contact||existing.question!==question) throw new Error('Request ID was already used for different details.');
      return {success:true,demo:true,request_id:existing.id,saved:true,notification:'See inbox delivery status',replayed:true};
    }
    const reference=id('CB');
    await db.batch([
      db.prepare('INSERT INTO callbacks (id,request_id,patient,phone,question,preferred_time,status,owner,notes,conversation_id,created_at,updated_at) VALUES (?,?,?,?,?,?,\'New\',\'Unassigned\',\'\',?,?,?)').bind(reference,requestId,patient,contact,question,preferred,conversation,now(),now()),
      ...['pushover','sheets'].map(kind=>db.prepare("INSERT INTO jobs (id,kind,record_id,status,attempts,next_attempt,updated_at) VALUES (?,?,?,'pending',0,?,?)").bind(id('JOB'),kind,reference,now(),now())),
    ]);
    // Durable request and outbox are committed before attempting delivery.
    await processJobs(reference);
    const notification=await db.prepare("SELECT status FROM jobs WHERE record_id=? AND kind='pushover'").bind(reference).first<{status:string}>();
    return {success:true,demo:true,request_id:reference,saved:true,notification:notification?.status==='sent'?'sent':'pending',message:'Demo request saved to the staff inbox. This is not a promise of a clinical callback.'};
  }
  throw new Error('Unknown reception action.');
}
