import {body,claimError,json,memberClient,sameOrigin} from '../../../../lib/community';
export async function POST(req:Request){try{
 if(!sameOrigin(req))return json({error:'Invalid request origin.'},403);
 const client=await memberClient();if(!client)return json({error:'Sign in to claim a reward.'},401);
 const input=await body(req);if(typeof input.family!=='string'||(!['supabox','supabase-credits','dark-mode-tee'].includes(input.family)&&!/^team-award:[0-9a-f-]{36}$/.test(input.family)))return json({error:'This reward is not available yet.'},400);
 // Read only this verified member's rewards. Missing policy capability fails closed
 // during rollout; existing assignments can still be retrieved without allocation.
 const rewards=await client.rpc('community_my_rewards');
 if(rewards.error)return claimError(rewards.error.message);
 const reward=rewards.data?.rewards?.find((item:{family:string})=>item.family===input.family);
 if(reward?.code)return json({code:reward.code,family:reward.family,assigned_at:reward.assigned_at,existing:true});
 if(input.family!=='dark-mode-tee')return claimError('MANUAL_DISTRIBUTION');
 if(reward?.claimable!==true)return claimError(reward?.state==='Sold out'?'SOLD_OUT':reward?.state==='Expired'?'EXPIRED':reward?.state==='Not open'?'UNAVAILABLE':'INELIGIBLE');
 const {data,error}=await client.rpc('community_claim_reward',{p_family:input.family});return error?claimError(error.message):json(data);
 }catch{return json({error:'Could not complete the claim. You can safely retry.'},503);}}
