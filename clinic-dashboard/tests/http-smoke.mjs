import assert from 'node:assert/strict';
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:5173';
let cookie='';
async function call(path,method='GET',body,origin=base){
 const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method!=='GET'?{Origin:origin,'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
 const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {status:response.status,data,headers:response.headers};
}
async function act(action,payload){return call('/api/actions','POST',{action,payload});}
assert.equal((await call('/api/health')).status,200);
assert.equal((await call('/api/data')).status,401);
const login=await call('/signin-with-chatgpt?return_to=/');
cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
assert.ok(cookie,'Local sign-in should set an identity cookie');
assert.equal((await call('/')).status,200);
assert.equal((await call('/api/actions','POST',{action:'get_available_slots',payload:{}},'https://untrusted.example')).status,403);
assert.equal((await call('/api/tools/get_available_slots','POST',{})).status,401);
let slots;
for(let i=1;i<8;i++){
 const d=new Date(Date.now()+i*86400000).toISOString().slice(0,10);
 const result=await act('get_available_slots',{date:d,visit_type:'new_patient'});
 if(result.data.slots?.length>3){slots=result.data.slots;break;}
}
assert.ok(slots?.length>3,'Expected weekday availability');
const prefix=crypto.randomUUID();
const payload={request_id:prefix,patient:'Synthetic QA Patient',phone:'+12025550142',visit_type:'new_patient',start:slots[0],confirmed:true,synthetic_data:true};
const created=await act('create_appointment',payload);assert.equal(created.status,200,JSON.stringify(created.data));const reference=created.data.booking_reference;
const replay=await act('create_appointment',payload);assert.equal(replay.data.booking_reference,reference);assert.equal(replay.data.replayed,true);
const conflict=await act('create_appointment',{...payload,request_id:prefix+'-conflict',start:slots[1]});assert.equal(conflict.status,400);
const different=await act('create_appointment',{...payload,patient:'Different patient'});assert.equal(different.status,400);
// The public tool route independently requires its server-held API credential.
const badVerify=await act('start_booking_verification',{booking_reference:reference,phone:'+12025550199'});assert.equal(badVerify.status,400);
const challenge=await act('start_booking_verification',{booking_reference:reference,phone:payload.phone});assert.equal(challenge.data.success,true);
assert.equal((await act('verify_booking_access',{verification_id:challenge.data.verification_id,code:'000000'})).status,400);
assert.equal((await act('verify_booking_access',{verification_id:challenge.data.verification_id,code:'246810'})).data.success,true);
const moved=await act('reschedule_appointment',{booking_reference:reference,start:slots[3],confirmed:true});assert.equal(moved.data.success,true);
assert.equal((await act('cancel_appointment',{booking_reference:reference,confirmed:true})).data.success,true);
const callback={request_id:prefix+'-callback',patient:payload.patient,phone:payload.phone,question:'Synthetic QA question about insurance participation.',preferred_time:'Tomorrow morning, Eastern',consent:true,synthetic_data:true};
const saved=await act('create_callback_request',callback);assert.equal(saved.data.saved,true);
assert.equal((await act('create_callback_request',callback)).data.request_id,saved.data.request_id);
assert.equal((await call(`/api/callbacks/${saved.data.request_id}`,'PATCH',{status:'Resolved',owner:'QA',notes:'Synthetic test completed.'})).data.success,true);
const samples=await call('/api/data?sample=true');assert.equal(samples.status,200);assert.equal(samples.data.sample,true);assert.ok(samples.data.calls.every(c=>c.sample));
console.log('PASS: authentication, CSRF, tool authorization, slot availability, duplicate protection, overlap rejection, identity mismatch, demo verification, rescheduling, cancellation, durable callback, status update, and isolated sample metrics.');
