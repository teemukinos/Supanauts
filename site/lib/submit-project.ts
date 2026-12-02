import 'server-only';
import {randomUUID} from 'node:crypto';
import type {SupabaseClient} from '@supabase/supabase-js';
import {adminClient,json,rateLimit} from './community';
import {projectPreview} from './project-preview';
import {projectPayload,uuid} from './validation';

export async function submitProject(client:SupabaseClient, input:Record<string,unknown>) {
  const id=input.id?uuid(input.id):null;
  const home=await client.rpc('community_member_home');
  if(home.error)return json({error:'Active membership required.'},403);
  if(id&&!home.data.projects.some((project:{id:string})=>project.id===id))return json({error:'Project not found.'},404);
  const {data:user}=await client.auth.getUser();
  if(!user.user)return json({error:'Sign in first.'},401);
  if(!await rateLimit('project-preview:'+user.user.id,5,3600))return json({error:'Submission limit reached. Try again later.'},429);
  const submitted=input.payload as {website_url?:unknown;image_id?:unknown}|undefined;
  const imageId=submitted?.image_id?uuid(submitted.image_id):null;
  if(imageId){
    const image=await client.rpc('community_media_access',{p_id:imageId});
    if(image.error||image.data?.mime!=='image/webp')return json({error:'Choose an available image upload.'},400);
  }
  const preview=await projectPreview(submitted?.website_url,!imageId);
  const media:string[]=imageId?[imageId]:[];let uploadedPath:string|null=null;
  if(preview.image){
    const mediaId=randomUUID();
    const registration=await client.rpc('community_register_media',{p_id:mediaId,p_mime:'image/webp',p_bytes:preview.image.length,p_duration:null});
    if(!registration.error){
      const uploaded=await adminClient().storage.from('community-quarantine').upload(registration.data,preview.image,{contentType:'image/webp',upsert:false});
      if(!uploaded.error){media.push(mediaId);uploadedPath=registration.data;}
    }
  }
  // The save RPC independently checks ownership of every media ID, including uploads.
  const payload=projectPayload({...preview,media,homepage_image:media.length?'/api/media/'+media[0]:'',preview_source:imageId?'upload':'website'});
  const saved=await client.rpc('community_save_project',{p_id:id,p_payload:payload,p_submit:true});
  if(saved.error){
    // Only a confirmed database rejection permits cleanup; transport failures are ambiguous.
    if(uploadedPath&&/^[0-9A-Z]{5}$/.test(saved.error.code||''))await adminClient().storage.from('community-quarantine').remove([uploadedPath]);
    return json({error:'Could not save your project. Please retry.'},400);
  }
  return json({ok:true,result:saved.data,preview_status:payload.preview_status});
}
