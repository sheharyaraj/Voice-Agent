import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { settings, AGENT_ID, eleven } from './providers';

export const database = () => {
  if (!env.DB) throw new Error('Reception database is unavailable.');
  return env.DB;
};
export const json = (body: unknown, status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function staff(request: Request, write=false) {
  if (!(await getChatGPTUser())) return json({error:'Sign in to access the reception desk.'},401);
  if (write && request.headers.get('origin') !== new URL(request.url).origin) return json({error:'Invalid request origin.'},403);
  return null;
}
export async function readBody(request: Request) {
  const text = await request.text();
  if (text.length > 20000) throw new Error('Request is too large.');
  return JSON.parse(text);
}
export const now = () => new Date().toISOString();
export const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
export const clean = (x: unknown, max=300) => typeof x === 'string' ? x.trim().slice(0,max) : '';
export function secureEqual(a: string,b: string) {
  if (a.length !== b.length) return false;
  let difference=0; for (let i=0;i<a.length;i++) difference |= a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
export async function toolAuth(request: Request) {
  const secret=settings().TOOL_API_SECRET;
  if (!secret || !secureEqual(request.headers.get('authorization')??'',`Bearer ${secret}`)) return json({error:'Unauthorized'},401);
  return null;
}
export async function realCalls() {
  const data = await eleven(`/v1/convai/conversations?agent_id=${AGENT_ID}&page_size=50`);
  return { calls:(data.conversations??[]).map((c:any)=>({id:c.conversation_id,patient:c.call_summary_title||'Caller',startedAt:new Date(c.start_time_unix_secs*1000).toISOString(),status:c.status,duration:c.call_duration_secs,intent:'unknown',outcome:c.call_successful==='success'?'completed':c.call_successful==='failure'?'needs review':'unknown',summary:c.transcript_summary||'',sample:false})),hasMore:!!data.has_more,nextCursor:data.next_cursor??null };
}
