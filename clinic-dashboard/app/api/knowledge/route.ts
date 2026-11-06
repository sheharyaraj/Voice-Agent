import {staff,json} from '@/lib/server';
import {settings} from '@/lib/providers';
const documents=[
 {id:'GySlT73aobMOlRsCeZzY',title:'The clinic at a glance',description:'Hours, time zone, clinic identity, and reception scope.'},
 {id:'dGhOPx1JGwW9IdwSa8BA',title:'Services & self-pay fees',description:'Appointment types, USD pricing, and payment questions.'},
 {id:'mnuVyKzWD5WrNW2GCqV1',title:'A smooth appointment',description:'Booking, arrival, cancellation, and verification policies.'},
 {id:'dAcI3GIljYLjWD1gNpkA',title:'When a person can help',description:'Human follow-up, unanswered questions, and clinical boundaries.'},
];
export async function GET(request:Request){
 const denied=await staff(request);if(denied)return denied;
 try {
  const result=await Promise.all(documents.map(async doc=>{
    const response=await fetch(`https://api.elevenlabs.io/v1/convai/knowledge-base/${doc.id}/content`,{headers:{'xi-api-key':settings().ELEVENLABS_API_KEY!},signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('Document read failed');
    return {...doc,content:await response.text()};
  }));
  return json({documents:result});
 }catch{return json({error:'Clinic knowledge could not be loaded. Please try again.'},502);}
}
