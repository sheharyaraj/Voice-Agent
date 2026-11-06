import { staff,json,readBody,database,clean,now } from '@/lib/server';
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  const denied=await staff(request,true);if(denied)return denied;
  try {
    const p=await readBody(request),reference=(await params).id;
    if(!['New','Assigned','Contacted','Resolved'].includes(p.status))return json({error:'Invalid callback status'},400);
    const db=database();
    const r=await db.prepare('UPDATE callbacks SET status=?,owner=?,notes=?,updated_at=? WHERE id=?').bind(p.status,clean(p.owner,100)||'Unassigned',clean(p.notes,2000),now(),reference).run();
    if(!r.meta.changes)return json({error:'Request not found'},404);
    await db.prepare("UPDATE jobs SET status='pending',attempts=0,next_attempt=?,updated_at=? WHERE record_id=? AND kind='sheets'").bind(now(),now(),reference).run();
    return json({success:true});
  }catch{return json({error:'Could not update the callback request.'},400);}
}
