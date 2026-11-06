import {json,database,now} from '@/lib/server';
import {processJobs} from '@/lib/actions';
// This endpoint relies on the Site's owner-private dispatch boundary for
// unattended service access. Never change Site audience without adding auth.
export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return json({error:'Invalid origin'},403);
 const cutoff=new Date(Date.now()-24*3600000).toISOString();
 const overdue=await database().prepare("SELECT id,updated_at FROM callbacks WHERE status!='Resolved' AND updated_at<? LIMIT 20").bind(cutoff).all<{id:string,updated_at:string}>();
 for(const c of overdue.results){
  const bucket=new Date().toISOString().slice(0,10);
  await database().prepare("INSERT OR IGNORE INTO jobs (id,kind,record_id,status,attempts,next_attempt,updated_at) VALUES (?,'pushover',?,'pending',0,?,?)").bind(`REMINDER-${c.id}-${bucket}`,c.id,now(),now()).run();
 }
 const results=await processJobs();
 return json({success:true,processed:results.length,results});
}
