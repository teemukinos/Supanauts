import 'server-only';
import sharp from 'sharp';
import {url} from './validation';

type Preview = {title:string;description:string;demo_url:string;image:Buffer|null};

export async function projectPreview(value:unknown):Promise<Preview> {
  const parsed = new URL(url(value));
  if (parsed.port && !['80','443'].includes(parsed.port)) throw Error('Use a public HTTP or HTTPS link on port 80 or 443.');
  const fallback:Preview = {
    title:parsed.hostname.replace(/^www\./,''),
    description:'Project details are unavailable. Visit the website to learn more.',
    demo_url:parsed.href,image:null
  };
  const endpoint=process.env.CAPTURE_WORKER_URL, token=process.env.CAPTURE_WORKER_TOKEN;
  if(!endpoint||!token)return fallback;
  let response:Response;
  try {
    response=await fetch(new URL('/capture',endpoint),{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({url:parsed.href}),redirect:'error',signal:AbortSignal.timeout(27000),cache:'no-store'});
  } catch {return fallback;}
  if(response.status===400)throw Error('Use a public HTTP or HTTPS website link.');
  if(!response.ok)return fallback;
  try {
    const reader=response.body?.getReader();if(!reader)return fallback;
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>3000000){await reader.cancel();return fallback;}chunks.push(value);}
    const data=JSON.parse(Buffer.concat(chunks).toString());
    const title=typeof data.title==='string'?data.title.trim().slice(0,120):'';
    const description=typeof data.description==='string'?data.description.trim().slice(0,500):'';
    const result={...fallback,title:title.length>=3?title:fallback.title,description:description.length>=20?description:fallback.description,demo_url:url(data.demo_url)||fallback.demo_url};
    if(typeof data.image!=='string')return result;
    const bytes=Buffer.from(data.image,'base64');
    if(bytes.length>2*1024*1024)return result;
    try {
      const metadata=await sharp(bytes,{limitInputPixels:1440*900}).metadata();
      if(metadata.format!=='webp'||metadata.width!==1440||metadata.height!==900)return result;
      return {...result,image:await sharp(bytes).webp({quality:82}).toBuffer()};
    }catch{return result;}
  }catch{return fallback;}
}
