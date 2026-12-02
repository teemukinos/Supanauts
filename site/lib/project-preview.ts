import 'server-only';
import sharp from 'sharp';
import {Parser} from 'htmlparser2';
import {url} from './validation';
import {publicWeb, publicWebsiteUrl, UnsafeWebsite} from './public-web';

type Preview = {title:string;description:string;demo_url:string;image:Buffer|null};

export function previewMetadata(html:string) {
  const meta = new Map<string,string>();
  let title = '', inTitle = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === 'title') inTitle = true;
      if (name === 'meta') {
        const key = (attrs.property || attrs.name || '').toLowerCase();
        if (attrs.content?.trim() && !meta.has(key)) meta.set(key, attrs.content.trim());
      }
      // Read document metadata only. Never execute scripts or load subresources.
      if (name === 'body') parser.pause();
    },
    ontext(value) {if (inTitle) title += value;},
    onclosetag(name) {if (name === 'title') inTitle = false; if (name === 'head') parser.pause();},
  }, {decodeEntities:true});
  parser.end(html);
  const clean = (value:string, limit:number) => value.replace(/\s+/g,' ').trim().slice(0,limit);
  return {
    title:clean(meta.get('og:title') || meta.get('twitter:title') || title,120),
    description:clean(meta.get('og:description') || meta.get('description') || meta.get('twitter:description') || '',500),
    image:meta.get('og:image') || meta.get('og:image:url') || meta.get('twitter:image') || '',
  };
}

export async function projectPreview(value:unknown, includeImage = true):Promise<Preview> {
  const parsed = publicWebsiteUrl(url(value));
  const fallback:Preview = {
    title:parsed.hostname.replace(/^www\./,''),
    description:'Visit the project website to learn more.',
    demo_url:parsed.href, image:null,
  };
  const signal = AbortSignal.timeout(12000);
  let page;
  try {page = await publicWeb(parsed.href, 'html', signal);}
  catch (error) {if (error instanceof UnsafeWebsite) throw error; return fallback;}
  const metadata = previewMetadata(page.bytes.toString('utf8'));
  const result = {...fallback, title:metadata.title.length >= 3 ? metadata.title : fallback.title,
    description:metadata.description.length >= 20 ? metadata.description : fallback.description,
    demo_url:page.url};
  if (!includeImage || !metadata.image) return result;
  try {
    const image = await publicWeb(new URL(metadata.image, page.url).href, 'image', signal);
    const bytesIn = image.bytes;
    const raster = bytesIn.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])) ||
      bytesIn.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
      (bytesIn.subarray(0,4).toString() === 'RIFF' && bytesIn.subarray(8,12).toString() === 'WEBP');
    if (!raster) return result;
    const options = {limitInputPixels:16000000};
    const info = await sharp(image.bytes, options).metadata();
    if (!['jpeg','png','webp'].includes(info.format || '') || (info.pages || 1) > 1) return result;
    const bytes = await sharp(image.bytes, options).rotate()
      .resize({width:1440,height:900,fit:'inside',withoutEnlargement:true})
      .webp({quality:82}).toBuffer();
    if (bytes.length > 2000000) return result;
    return {...result, image:bytes};
  } catch {return result;}
}
