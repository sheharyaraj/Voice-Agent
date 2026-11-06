import {storedSecret} from './vault';
import {settings} from './providers';
const encoder=new TextEncoder();
const encode=(value:string|Uint8Array)=>btoa(typeof value==='string'?value:String.fromCharCode(...value)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
export function spreadsheetId(value:string){const match=value.match(/\/spreadsheets\/d\/([^/]+)/);return match?match[1]:value.trim();}
export async function googleToken(scope:string,provided?:{email:string,key:string}){
 const email=provided?.email??await storedSecret('GOOGLE_SERVICE_ACCOUNT_EMAIL');
 let pem=provided?.key??await storedSecret('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
 if(!email||!email.endsWith('.iam.gserviceaccount.com'))throw new Error('Google setup needs the service-account email ending .iam.gserviceaccount.com, not a personal Gmail address.');
 if(!pem)throw new Error('Google service-account private key is missing.');
 pem=pem.trim();
 if(pem.startsWith('"')||pem.startsWith('{')){try{const parsed=JSON.parse(pem);pem=typeof parsed==='string'?parsed:parsed.private_key??pem;}catch{}}
 let signingKey:CryptoKey;
 try{const raw=String(pem??'').replace(/\\n/g,'\n').replace(/-----[^-]+-----|\s/g,'');signingKey=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}
 catch{throw new Error('The private key is invalid. Paste the private_key value from the service-account JSON key, including its BEGIN/END PRIVATE KEY lines.');}
 const now=Math.floor(Date.now()/1000),unsigned=`${encode(JSON.stringify({alg:'RS256',typ:'JWT'}))}.${encode(JSON.stringify({iss:email,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}))}`;
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signingKey,encoder.encode(unsigned));
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:`${unsigned}.${encode(new Uint8Array(signature))}`}),signal:AbortSignal.timeout(8000)});
 const data=await response.json() as {access_token?:string};
 if(!response.ok||!data.access_token)throw new Error('Google service-account authentication failed. Check that its JSON key is current and enabled.');
 return data.access_token;
}
export const calendarEnabled=()=>!!settings().GOOGLE_CALENDAR_ID;
export async function calendarClient(){
 const calendarId=settings().GOOGLE_CALENDAR_ID;if(!calendarId)throw new Error('Clinic calendar is not configured.');
 const token=await googleToken('https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy');
 async function call(path:string,method='GET',body?:unknown,missing=false){
  const response=await fetch(`https://www.googleapis.com/calendar/v3${path}`,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(6000)});
  if(missing&&[404,410].includes(response.status))return null;
  if(!response.ok)throw new Error(`Google Calendar returned ${response.status}. Check API access and share the clinic calendar with the service account using Make changes to events.`);
  return response.status===204?{}:response.json() as Promise<any>;
 }
 const events=`/calendars/${encodeURIComponent(calendarId)}/events`;
 return{calendarId,call,events};
}
export async function calendarBusy(start:string,end:string,excludeEventId?:string,client?:Awaited<ReturnType<typeof calendarClient>>){
 const c=client??await calendarClient();
 if(excludeEventId){
  const result=await c.call(`${c.events}?timeMin=${encodeURIComponent(start)}&timeMax=${encodeURIComponent(end)}&singleEvents=true&maxResults=250&fields=items(id,start,end,status,transparency),nextPageToken`);
  if(result.nextPageToken)throw new Error('Calendar has too many events to safely verify this slot. Staff assistance is required.');
  return(result.items??[]).filter((event:any)=>event.id!==excludeEventId&&event.status!=='cancelled'&&event.transparency!=='transparent').map((event:any)=>({start:event.start?.dateTime??`${event.start?.date}T00:00:00Z`,end:event.end?.dateTime??`${event.end?.date}T00:00:00Z`}));
 }
 const result=await c.call('/freeBusy','POST',{timeMin:start,timeMax:end,timeZone:'America/New_York',items:[{id:c.calendarId}]});
 const value=result.calendars?.[c.calendarId];if(!value||value.errors?.length)throw new Error('Calendar availability is unavailable. Verify the clinic calendar sharing permissions.');
 return value.busy??[];
}
export async function validateSheets(email:string,key:string,rawId:string){
 const token=await googleToken('https://www.googleapis.com/auth/spreadsheets',{email,key});
 const response=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId(rawId))}?fields=spreadsheetId,sheets.properties.title`,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error(`Google Sheets returned ${response.status}. Enable its API and share the spreadsheet with the service-account email as Editor.`);
 const sheet=await response.json() as any;
 return sheet;
}
export async function sheetsClient(){
 const rawId=await storedSecret('GOOGLE_SHEETS_ID');if(!rawId)throw new Error('Google Sheets is not configured.');
 const id=spreadsheetId(rawId),token=await googleToken('https://www.googleapis.com/auth/spreadsheets');
 async function call(path:string,method='GET',body?:unknown){
  const response=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}${path}`,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error(`Google Sheets returned ${response.status}. Enable its API and share the spreadsheet with the service-account email as Editor.`);
  return response.json() as Promise<any>;
 }
 return {id,call};
}
export async function ensureCallbackTab(client:Awaited<ReturnType<typeof sheetsClient>>){
 const metadata=await client.call('?fields=sheets.properties.title');
 if(!metadata.sheets?.some((sheet:any)=>sheet.properties.title==='Callbacks')){
  try{await client.call(':batchUpdate','POST',{requests:[{addSheet:{properties:{title:'Callbacks'}}}]});}
  catch(error){const reread=await client.call('?fields=sheets.properties.title');if(!reread.sheets?.some((s:any)=>s.properties.title==='Callbacks'))throw error;}
 }
 const range=encodeURIComponent('Callbacks!A1:H1');
 const headings=['ID','Created','Name','Phone','Question','Preferred time','Status','Owner'];
 const current=await client.call(`/values/${range}`),values=current.values?.[0]??[];
 if(values.every((value:any)=>!String(value).trim()))await client.call(`/values/${range}?valueInputOption=RAW`,'PUT',{values:[headings]});
 else if(headings.some((value,i)=>String(values[i]??'').trim().toLowerCase()!==value.toLowerCase()))throw new Error('The Callbacks tab has different headings. Use ID, Created, Name, Phone, Question, Preferred time, Status, Owner. Existing cells were not overwritten.');
}
