import { staff,json } from '@/lib/server';
import { elevenClient,AGENT_ID } from '@/lib/providers';
export async function POST(request:Request) {
  const denied=await staff(request,true);if(denied)return denied;
  try{
    const token=await elevenClient().conversationalAi.conversations.getWebrtcToken({agentId:AGENT_ID});
    return json({token:token.token});
  }catch{return json({error:'Could not start Maya. Check the ElevenLabs connection and available credits.'},502);}
}
