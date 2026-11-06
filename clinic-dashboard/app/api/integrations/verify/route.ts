import {staff,toolAuth,json,readBody,database,now} from '@/lib/server';
import {storedSecret} from '@/lib/vault';
import {calendarClient,sheetsClient,ensureCallbackTab} from '@/lib/google';
import {recordCheck} from '@/lib/integration-checks';
import {action,processJobs} from '@/lib/actions';
export async function POST(request:Request){
 const denied=request.headers.has('authorization')?await toolAuth(request):await staff(request,true);if(denied)return denied;
 const p=await readBody(request);
 if(p.action==='booking-check'){
  const booking=await database().prepare('SELECT id,status,sync_status,start,end,calendar_event_id FROM bookings WHERE id=?').bind(String(p.booking_reference??'')).first<any>();
  if(!booking)return json({error:'Booking not found.'},404);
  const c=await calendarClient();
  const event=booking.calendar_event_id?await c.call(`${c.events}/${encodeURIComponent(booking.calendar_event_id)}`,'GET',undefined,true):null;
  return json({booking,calendar_event:event?{id:event.id,status:event.status,start:event.start?.dateTime,end:event.end?.dateTime}:null});
 }
 if(p.action==='callback-test'){
  const stable=typeof p.request_id==='string'?p.request_id:'';if(!stable)return json({error:'A stable test request ID is required.'},400);
  const saved=await action('create_callback_request',{request_id:`TEST-${stable}`,patient:'Integration check (synthetic)',phone:'+12025550142',question:'Synthetic integration verification. No patient follow-up is required.',preferred_time:'No callback required — integration test only',consent:true,synthetic_data:true});
  if(!saved.success||!('request_id' in saved))return json(saved,400);
  const ref=saved.request_id;
  await database().prepare("UPDATE callbacks SET status='Resolved',owner='Integration test',notes='Synthetic test completed; no follow-up required.',updated_at=? WHERE id=?").bind(now(),ref).run();
  await database().prepare("UPDATE jobs SET status='pending',attempts=0,next_attempt=? WHERE record_id=? AND kind='sheets'").bind(now(),ref).run();
  await processJobs(ref);
  const deliveries=await database().prepare('SELECT kind,status,last_error FROM jobs WHERE record_id=?').bind(ref).all();
  return json({success:true,request_id:ref,deliveries:deliveries.results});
 }
 const result:Record<string,any>={};
 await Promise.all([
  (async()=>{try{
   const token=await storedSecret('PUSHOVER_TOKEN'),user=await storedSecret('PUSHOVER_USER');if(!token||!user)throw new Error('Pushover credentials are missing.');
   const r=await fetch('https://api.pushover.net/1/users/validate.json',{method:'POST',body:new URLSearchParams({token,user}),signal:AbortSignal.timeout(8000)});const j=await r.json() as any;
   if(!r.ok||j.status!==1)throw new Error('Pushover rejected the recipient or application token.');
   result.pushover={status:'ready',detail:'Application and recipient validated.'};
  }catch(e){result.pushover={status:'error',detail:e instanceof Error?e.message:'Pushover validation failed.'};}await recordCheck('pushover',result.pushover.status,result.pushover.detail);})(),
  (async()=>{try{
   const c=await sheetsClient();if(p.writeTests===true)await ensureCallbackTab(c);const metadata=await c.call('?fields=spreadsheetId,sheets.properties.title');
   const tabs=metadata.sheets?.map((s:any)=>s.properties.title)??[];if(!tabs.includes('Callbacks'))throw new Error('Create a spreadsheet tab named Callbacks.');
   if(p.writeTests===true){const range=encodeURIComponent('Callbacks!J1:K2');const stamp=now();await c.call(`/values/${range}?valueInputOption=RAW`,'PUT',{values:[['Cedar Grove connection test','Passed'],['Verified at',stamp]]});const back=await c.call(`/values/${range}`);if(back.values?.[1]?.[1]!==stamp)throw new Error('Spreadsheet test write could not be read back.');}
   result.google_sheets={status:p.writeTests?'ready':'readable',detail:p.writeTests?'Test cells J1:K2 written and read back.':'Spreadsheet and Callbacks tab are readable; write test pending.',tabs};
  }catch(e){result.google_sheets={status:'error',detail:e instanceof Error?e.message:'Sheets validation failed.'};}await recordCheck('google_sheets',result.google_sheets.status,result.google_sheets.detail);})(),
  (async()=>{try{
   const c=await calendarClient();const access=await c.call(`${c.events}?maxResults=1&fields=accessRole,items(id)&timeMin=${encodeURIComponent(now())}`);
   const priorWrite=await database().prepare("SELECT id FROM bookings WHERE calendar_event_id IS NOT NULL AND sync_status='synced' LIMIT 1").first();
   const ready=['owner','writer','writerWithoutPrivateAccess'].includes(access.accessRole)&&!!priorWrite;
   result.google_calendar={status:ready?'ready':'readable',detail:ready?'Calendar access and booking writes verified.':'Clinic calendar is readable; booking write verification pending.',calendar_id:c.calendarId};
  }catch(e){result.google_calendar={status:'error',detail:e instanceof Error?e.message:'Calendar validation failed.'};}await recordCheck('google_calendar',result.google_calendar.status,result.google_calendar.detail);})(),
 ]);
 return json({checked_at:now(),service_account_email:await storedSecret('GOOGLE_SERVICE_ACCOUNT_EMAIL'),results:result});
}
