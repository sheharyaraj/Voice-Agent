import { processJobs } from '@/lib/actions';
import { staff,json,database,now } from '@/lib/server';
export async function POST(request:Request) {
  const denied=await staff(request,true);if(denied)return denied;
  if(new URL(request.url).searchParams.get('retry')==='true') await database().prepare("UPDATE jobs SET attempts=0,next_attempt=? WHERE status='pending'").bind(now()).run();
  return json({results:await processJobs()});
}
