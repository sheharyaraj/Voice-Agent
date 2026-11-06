import {database,now} from './server';
export async function recordCheck(id:string,status:string,detail:string){
 if(status==='readable'){const previous=await database().prepare('SELECT status FROM integration_checks WHERE id=?').bind(id).first<{status:string}>();if(previous?.status==='ready')return;}
 await database().prepare('INSERT INTO integration_checks (id,status,detail,checked_at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,detail=excluded.detail,checked_at=excluded.checked_at').bind(id,status,detail,now()).run().catch(()=>{});
}
