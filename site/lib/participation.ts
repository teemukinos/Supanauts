import 'server-only';
import {authClient} from './community';
import ownerPreviews from './owner-project-previews.json';
export type ContentData={title:string;description:string;homepage_image?:string;preview_status?:'ready'|'unavailable';date_label?:string;body?:string;city?:string;starts_at?:string;ends_at?:string;timezone?:string;venue?:string;registration_url?:string;cancelled?:boolean;resources?:{title:string;url:string}[];supporters?:{name:string;role:string;url:string}[];promotion_permission?:boolean;media?:string[];maker?:string;maker_link?:string;technologies?:string;learned?:string;help?:string;demo_url?:string;repository_url?:string;event?:string};
export type ContentItem={id:string;kind:'event'|'story';slug:string;data:ContentData;published_at:string};
export type ProjectItem={id:string;slug:string;revision:string;data:ContentData;published_at:string};
export type RewardOffer={family:string;title:string;details:{eligibility?:string;value?:string;instructions?:string;redemption_url?:string;deadline?:string};state:string;available:number|null};
export type PublicCommunity={content:ContentItem[];projects:ProjectItem[];whatsapp:{community?:string;announcements?:string;builders?:string};rewards:RewardOffer[];updated_at?:string;unavailable?:boolean;preview?:boolean};
const ownerProjects:ProjectItem[]=ownerPreviews.map(project=>({
 id:'owner-'+project.slug,slug:project.slug,revision:'owner',published_at:project.captured_at,
 data:{title:project.title,description:project.description,demo_url:project.demo_url,homepage_image:project.homepage_image}
}));
function projectKey(value?:string){try{const u=new URL(value||'');return u.hostname.toLowerCase().replace(/^www\./,'')+u.pathname.replace(/\/+$/,'');}catch{return value;}}
function withOwnerProjects(projects:ProjectItem[]){return [...ownerProjects,...projects.filter(project=>!ownerProjects.some(owner=>projectKey(owner.data.demo_url)===projectKey(project.data.demo_url)))];}
export async function publicCommunity():Promise<PublicCommunity>{try{const {data,error}=await authClient().rpc('community_public');if(error)throw error;return {...data,projects:withOwnerProjects(data.projects),whatsapp:{}};}catch{return {content:[],projects:ownerProjects,whatsapp:{},rewards:[],unavailable:true,preview:!process.env.SUPABASE_URL};}}
export function siteOrigin(){return process.env.PUBLIC_SITE_ORIGIN||process.env.APP_ORIGIN||'http://127.0.0.1:3018';}
export function absolute(path:string){return new URL(path,siteOrigin()).toString();}
export function contentPath(kind:string,slug:string){return `/${kind==='project'?'projects':kind==='event'?'events':'stories'}/${encodeURIComponent(slug)}`;}
