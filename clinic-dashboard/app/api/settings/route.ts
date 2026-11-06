import { staff,json,readBody,clean } from '@/lib/server';
import { saveSecret,storedSecret } from '@/lib/vault';
import { notifyStaff } from '@/lib/providers';
import {validateSheets,spreadsheetId} from '@/lib/google';
const allowed=['PUSHOVER_TOKEN','PUSHOVER_USER','GOOGLE_SHEETS_ID','GOOGLE_SERVICE_ACCOUNT_EMAIL','GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY'];
export async function POST(request:Request) {
  const denied=await staff(request,true);if(denied)return denied;
  try {
    const p=await readBody(request);
    for(const [key,value]of Object.entries(p.values??{})){if(!allowed.includes(key)||typeof value!=='string'||value.length>12000)return json({error:'Invalid connection setting.'},400);}
    if(p.action==='test-pushover') {await notifyStaff('TEST-RECEPTION');return json({success:true,message:'Test notification accepted by Pushover.'});}
    if(p.provider==='pushover') {
      const token=clean(p.values?.PUSHOVER_TOKEN,100)||await storedSecret('PUSHOVER_TOKEN');
      const user=clean(p.values?.PUSHOVER_USER,100)||await storedSecret('PUSHOVER_USER');
      if(!token||!user)return json({error:'Enter both Pushover keys.'},400);
      const r=await fetch('https://api.pushover.net/1/users/validate.json',{method:'POST',body:new URLSearchParams({token,user}),signal:AbortSignal.timeout(10000)});
      const result=await r.json() as {status?:number};if(!r.ok||result.status!==1)return json({error:'Pushover could not validate these keys.'},400);
    }
    if(p.provider==='sheets'){
     const email=clean(p.values?.GOOGLE_SERVICE_ACCOUNT_EMAIL,300)||await storedSecret('GOOGLE_SERVICE_ACCOUNT_EMAIL');
     const key=clean(p.values?.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY,12000)||await storedSecret('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
     const sheet=clean(p.values?.GOOGLE_SHEETS_ID,1000)||await storedSecret('GOOGLE_SHEETS_ID');
     if(!email||!key||!sheet)return json({error:'Enter the spreadsheet ID, service-account email, and JSON private_key value.'},400);
     await validateSheets(email,key,sheet);p.values.GOOGLE_SHEETS_ID=spreadsheetId(sheet);
    }
    for(const [key,value] of Object.entries(p.values??{})) {
      if(!allowed.includes(key)||typeof value!=='string'||value.length>12000)return json({error:'Invalid connection setting.'},400);
    }
    for(const [key,value] of Object.entries(p.values??{})) if(value)await saveSecret(key,value as string);
    return json({success:true,message:'Connection settings saved securely.'});
  }catch(e){return json({error:e instanceof Error?e.message:'Could not save the connection.'},400);}
}
