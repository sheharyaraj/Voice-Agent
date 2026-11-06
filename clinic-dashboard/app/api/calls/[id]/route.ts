import { staff,json,database,now } from '@/lib/server';
import { eleven,AGENT_ID } from '@/lib/providers';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  const denied=await staff(request);if(denied)return denied;
  try{
    const reference=(await params).id;
    const c=await eleven(`/v1/convai/conversations/${encodeURIComponent(reference)}`);
    if(c.agent_id!==AGENT_ID)return json({error:'Conversation does not belong to Maya.'},403);
    const collected=c.analysis?.data_collection_results??{};
    const intent=collected.intent?.value??'unknown';
    const record={id:c.conversation_id,patient:c.analysis?.call_summary_title||'Caller',startedAt:new Date((c.metadata?.start_time_unix_secs??0)*1000).toISOString(),status:c.status,duration:c.metadata?.call_duration_secs,intent,outcome:c.analysis?.call_successful??'unknown',summary:c.analysis?.transcript_summary??'',transcript:(c.transcript??[]).map((t:any)=>({role:t.role,message:t.message,time:t.time_in_call_secs,tools:t.tool_results?.map((r:any)=>({name:r.tool_name,error:r.is_error}))??[]})),evaluation:c.analysis?.evaluation_criteria_results??{},sample:false};
    await database().prepare('INSERT INTO call_records (id,payload,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at').bind(reference,JSON.stringify(record),now()).run();
    return json(record);
  }catch{return json({error:'Conversation details are temporarily unavailable.'},502);}
}
