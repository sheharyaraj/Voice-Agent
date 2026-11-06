import { env } from 'cloudflare:workers';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { storedSecret } from './vault';
import {sheetsClient,ensureCallbackTab} from './google';
import {recordCheck} from './integration-checks';

export const AGENT_ID = 'agent_1801m6m021bse1wrnw0jvpxq0ntp';
export const settings = () => env as unknown as Record<string, string | undefined>;
export const elevenClient = () => new ElevenLabsClient({ apiKey: settings().ELEVENLABS_API_KEY });
export async function eleven(path: string, method = 'GET', body?: unknown) {
  const key = settings().ELEVENLABS_API_KEY;
  if (!key) throw new Error('ElevenLabs credentials are not configured.');
  const response = await fetch(`https://api.elevenlabs.io${path}`, { method, headers: { 'xi-api-key': key, 'Content-Type':'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`ElevenLabs returned ${response.status}. Please check the connection.`);
  if (response.status === 204) return null;
  return response.json() as Promise<any>;
}
export async function nativeConnections() {
  // Auth connections are read-only here; users authorize provider access in ElevenLabs.
  const result = await eleven('/v1/convai/tools');
  const connections=(result.tools??[]).filter((t:any)=>t.tool_config?.api_integration_id==='google_calendar'||t.tool_config?.name==='cedar_grove_calendar_availability').map((t:any)=>({id:t.tool_config.api_integration_connection_id??t.tool_config.api_schema?.auth_connection?.auth_connection_id,integration_id:'google_calendar',name:'Clinic Google Calendar OAuth',status:'configured'}));
  return {secrets:[],authConnections:connections};
}
export async function notifyStaff(requestId: string) {
  const s = settings();
  const token=await storedSecret('PUSHOVER_TOKEN'),user=await storedSecret('PUSHOVER_USER');
  if (!token || !user) throw new Error('Pushover is not connected. Request remains saved in the inbox.');
  const response = await fetch('https://api.pushover.net/1/messages.json', { method: 'POST', body: new URLSearchParams({ token, user, title:'Cedar Grove | Follow-up needed', message:`Reception request ${requestId} is awaiting staff review. Open the private inbox for callback details.`, ...(s.APP_ORIGIN ? {url:`${s.APP_ORIGIN}/?view=followups`,url_title:'Open reception inbox'} : {}) }), signal:AbortSignal.timeout(10000) });
  const data = await response.json() as {status?:number};
  if (!response.ok || data.status !== 1) throw new Error('Pushover did not accept the notification.');
  await recordCheck('pushover','ready','A notification was accepted by Pushover.');
}
export async function appendSheet(id: string, values: unknown[]) {
  // Fixed row index allocation is persisted before writing. PUT is idempotent on retries.
  const row = Number(id);
  if (!Number.isInteger(row) || row < 2) throw new Error('Invalid spreadsheet row.');
  const client=await sheetsClient();
  await ensureCallbackTab(client);
  await client.call(`/values/${encodeURIComponent(`Callbacks!A${row}:H${row}`)}?valueInputOption=RAW`,'PUT',{values:[values]});
  await recordCheck('google_sheets','ready','Callback rows were written to the spreadsheet.');
}
