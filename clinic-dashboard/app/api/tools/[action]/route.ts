import { action } from '@/lib/actions';
import { database, id, json, now, readBody, toolAuth } from '@/lib/server';
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}) {
  const denied=await toolAuth(request); if(denied) return denied;
  const start=Date.now(); let name='',conversation:string|null=null,success=false;
  try {
    name=(await params).action;
    const p=await readBody(request); conversation=typeof p.conversation_id==='string'?p.conversation_id:null;
    const result=await action(name,p);success=true;return json(result);
  } catch(error) { return json({success:false,demo:true,error:error instanceof Error?error.message:'Reception action failed. No success can be confirmed.'}); }
  finally {await database().prepare('INSERT INTO tool_events (id,action,conversation_id,success,duration_ms,created_at) VALUES (?,?,?,?,?,?)').bind(id('EVENT'),name,conversation,success?1:0,Date.now()-start,now()).run().catch(()=>{});}
}
