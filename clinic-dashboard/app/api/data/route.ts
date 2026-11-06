import { database,json,staff,realCalls } from '@/lib/server';
import { metrics,sampleData } from '@/lib/domain.mjs';
import { eleven,nativeConnections,AGENT_ID,settings } from '@/lib/providers';
import { hasSecret } from '@/lib/vault';
import {calendarEnabled} from '@/lib/google';
export async function GET(request:Request) {
  const denied=await staff(request);if(denied)return denied;
  const sample=new URL(request.url).searchParams.get('sample')==='true';
  const errors:string[]=[];
  const db=database();
  const [bookings,callbacks,events,jobs]=await Promise.all([
    db.prepare('SELECT * FROM bookings ORDER BY start DESC LIMIT 200').all(),
    db.prepare('SELECT * FROM callbacks ORDER BY created_at DESC LIMIT 200').all(),
    db.prepare('SELECT * FROM tool_events ORDER BY created_at DESC LIMIT 500').all(),
    db.prepare('SELECT * FROM jobs ORDER BY updated_at DESC LIMIT 200').all(),
  ]);
  let calls:any[]=[],hasMore=false,agent:any=null,phoneNumbers:any[]=[],authConnections:any[]=[];
  await Promise.all([
    realCalls().then(r=>{calls=r.calls;hasMore=r.hasMore;}).catch(()=>errors.push('Call history could not be refreshed.')),
    eleven(`/v1/convai/agents/${AGENT_ID}`).then(r=>{agent=r;}).catch(()=>errors.push('Agent status could not be refreshed.')),
    eleven('/v1/convai/phone-numbers').then(r=>{phoneNumbers=Array.isArray(r)?r:r.phone_numbers??[];}).catch(()=>errors.push('Phone connection status is unavailable.')),
    nativeConnections().then(r=>{authConnections=r.authConnections;}).catch(()=>errors.push('Native integration status is unavailable.')),
  ]);
  const cached=await db.prepare('SELECT id,payload FROM call_records ORDER BY updated_at DESC LIMIT 50').all<{id:string,payload:string}>();
  const details=new Map(cached.results.map(c=>[c.id,JSON.parse(c.payload)]));
  calls=calls.map(c=>({...c,...details.get(c.id)}));
  const google=authConnections.filter((c:any)=>c.integration_id==='google_calendar');
  const checkRows=await db.prepare('SELECT * FROM integration_checks').all<any>();
  const checks=Object.fromEntries(checkRows.results.map(c=>[c.id,c]));
  const pushover=await hasSecret('PUSHOVER_TOKEN')&&await hasSecret('PUSHOVER_USER');
  const sheets=await hasSecret('GOOGLE_SHEETS_ID')&&await hasSecret('GOOGLE_SERVICE_ACCOUNT_EMAIL')&&await hasSecret('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  const data:any=sample?sampleData():{calls,bookings:bookings.results,callbacks:callbacks.results,events:events.results};
  return json({...data,metrics:metrics(data.calls,data.bookings,data.callbacks,data.events),jobs:sample?[]:jobs.results,errors,sample,hasMore:sample?false:hasMore,lastSync:new Date().toISOString(),calendarEnabled:calendarEnabled(),integrationChecks:checks,
    agent:{id:AGENT_ID,name:agent?.name??'Maya',connected:!!agent,model:agent?.conversation_config?.agent?.prompt?.llm??'Unknown',voice:'Sarah',knowledgeCount:agent?.conversation_config?.agent?.prompt?.knowledge_base?.length??0,toolCount:agent?.conversation_config?.agent?.prompt?.tool_ids?.length??0},
    integrations:[
      {id:'elevenlabs',name:'ElevenLabs',description:'Voice, conversations & native agent tools',connected:!!agent,native:true,status:agent?'Connected':'Unavailable'},
      {id:'google_calendar',name:'Google Calendar',description:checks.google_calendar?.detail??'Managed Google OAuth availability and verified backend booking',connected:checks.google_calendar?.status==='ready',native:true,status:checks.google_calendar?.status==='ready'?'Connected · verified':checks.google_calendar?.status==='error'?'Needs attention':checks.google_calendar?.status==='readable'?'Read access · verify writes':google.length?'OAuth configured · verify access':'Authorization needed'},
      {id:'google_sheets',name:'Google Sheets',description:checks.google_sheets?.detail??'Callback records mirrored to your sheet',connected:checks.google_sheets?.status==='ready',native:false,status:checks.google_sheets?.status==='ready'?'Connected · verified':checks.google_sheets?.status==='error'?'Needs attention':sheets?'Saved · verify sync':'Setup needed'},
      {id:'twilio',name:'Twilio',description:'Native phone number & human handoff',connected:phoneNumbers.some((n:any)=>n.assigned_agent?.agent_id===AGENT_ID),native:true,status:phoneNumbers.some((n:any)=>n.assigned_agent?.agent_id===AGENT_ID)?'Connected':'Number needed'},
      {id:'pushover',name:'Pushover',description:checks.pushover?.detail??'Staff notifications with a private inbox link',connected:pushover&&checks.pushover?.status!=='error',native:false,status:checks.pushover?.status==='error'?'Needs attention':pushover?'Validated':'Setup needed'},
      {id:'database',name:'Reception database',description:'Persistent demo bookings, inbox & retry queue',connected:true,native:false,status:'Connected'},
    ],phoneNumbers:phoneNumbers.map((n:any)=>({id:n.phone_number_id,number:n.phone_number,agentId:n.assigned_agent?.agent_id})),
    calendarConnections:google.map((c:any)=>({id:c.id,name:c.name,status:c.status})),secureSetup:!!settings().VAULT_KEY,
  });
}
