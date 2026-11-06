import {staff,json,readBody,clean} from '@/lib/server';
import {phone} from '@/lib/domain.mjs';
import {eleven,AGENT_ID} from '@/lib/providers';
export async function POST(request:Request){
 const denied=await staff(request,true);if(denied)return denied;
 try{
  const p=await readBody(request);
  if(p.confirmed!==true)return json({error:'Confirm that this dedicated number should route calls to Maya.'},400);
  const number=phone(p.phone_number),sid=clean(p.sid,100),token=clean(p.token,200);
  if(!/^(AC|SK)[a-f0-9]{32}$/i.test(sid)||!token)return json({error:'Enter a valid Twilio SID and its matching secret.'},400);
  const existing=await eleven('/v1/convai/phone-numbers');
  const numbers=Array.isArray(existing)?existing:existing.phone_numbers??[];
  const same=numbers.find((n:any)=>n.phone_number===number);
  if(same&&same.assigned_agent?.agent_id!==AGENT_ID)return json({error:'This number is assigned elsewhere. Review it in ElevenLabs before changing it.'},409);
  if(!same)await eleven('/v1/convai/phone-numbers','POST',{phone_number:number,label:'Cedar Grove demo',provider:'twilio',sid,token,agent_id:AGENT_ID,enable_sms:false,...(sid.startsWith('SK')?{account_auth_token:clean(p.account_auth_token,200)}:{})});
  if(p.transfer_number){
   const transfer=phone(p.transfer_number);
   if(transfer===number)return json({error:'Transfer destination must differ from the clinic number. Number imported; review transfer separately.'},400);
   const current=await eleven(`/v1/convai/agents/${AGENT_ID}`);
   const builtins={...current.conversation_config.agent.prompt.built_in_tools,transfer_to_number:{type:'system',name:'transfer_to_number',description:'Transfer to clinic reception when the caller requests a human during staffed hours. Save an agreed callback request first.',params:{system_tool_type:'transfer_to_number',transfers:[{transfer_destination:{type:'phone',phone_number:transfer},condition:'Caller requests a human during clinic opening hours and agrees to transfer.',transfer_type:'conference'}]}}};
   await eleven(`/v1/convai/agents/${AGENT_ID}?branch_id=${encodeURIComponent(current.branch_id)}`,'PATCH',{conversation_config:{agent:{prompt:{built_in_tools:builtins}}}});
  }
  return json({success:true,message:'Native Twilio phone connection saved. Rehearse an inbound call and transfer before presenting.'});
 }catch{return json({error:'Twilio setup could not be completed. Check the account, number ownership, permissions, and regional settings in ElevenLabs.'},400);}
}
