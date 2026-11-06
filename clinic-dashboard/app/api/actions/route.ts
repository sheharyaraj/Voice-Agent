import { action } from '@/lib/actions';
import { staff,json,readBody } from '@/lib/server';
export async function POST(request:Request) {
  const denied=await staff(request,true);if(denied)return denied;
  try { const p=await readBody(request);return json(await action(p.action,p.payload,true)); }
  catch(error){return json({error:error instanceof Error?error.message:'Action failed'},400);}
}
