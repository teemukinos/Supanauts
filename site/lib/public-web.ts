import 'server-only';
import http from 'node:http';
import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import ipaddr from 'ipaddr.js';

export class UnsafeWebsite extends Error {
  constructor() {super('Use a public HTTP or HTTPS website link on port 80 or 443.');}
}

export function publicWebsiteUrl(value:string) {
  const url = new URL(value);
  if (value.length > 2000 || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      (url.port && !['80', '443'].includes(url.port))) throw new UnsafeWebsite();
  return url;
}

export function isPublicAddress(address:string) {
  try {return ipaddr.process(address).range() === 'unicast';}
  catch {return false;}
}

async function publicAddress(hostname:string, signal:AbortSignal) {
  const host = hostname.replace(/^\[|\]$/g, '');
  signal.throwIfAborted();
  if (isIP(host)) {
    if (!isPublicAddress(host)) throw new UnsafeWebsite();
    return host;
  }
  let timer:ReturnType<typeof setTimeout>;
  const addresses = await Promise.race([
    lookup(host, {all:true, verbatim:true}),
    new Promise<never>((_, reject) => {timer = setTimeout(() => reject(Error('DNS timeout')), 2000);}),
  ]).finally(() => clearTimeout(timer));
  signal.throwIfAborted();
  if (!addresses.length || addresses.some(item => !isPublicAddress(item.address))) throw new UnsafeWebsite();
  return addresses[0].address;
}

// Pin the validated public IP on every redirect, preserving Host and TLS name.
// Never forward application credentials, cookies or ambient proxy settings.
export async function publicWeb(value:string, kind:'html'|'image', signal:AbortSignal) {
  let url = publicWebsiteUrl(value);
  const limit = kind === 'html' ? 1000000 : 4000000;
  for (let redirects = 0; redirects <= 3; redirects++) {
    const address = await publicAddress(url.hostname, signal);
    const result = await new Promise<{redirect?:string; bytes:Buffer}>((resolve, reject) => {
      const request = (url.protocol === 'https:' ? https : http).request({
        hostname:address, port:url.port || (url.protocol === 'https:' ? 443 : 80),
        servername:isIP(url.hostname.replace(/^\[|\]$/g, '')) ? undefined : url.hostname,
        path:url.pathname + url.search, method:'GET', agent:false, signal,
        headers:{Host:url.host, Accept:kind === 'html' ? 'text/html, application/xhtml+xml' : 'image/jpeg, image/png, image/webp',
          'Accept-Encoding':'identity', 'User-Agent':'Supanauts-Preview/1.0'},
      }, response => {
        response.on('error', reject);
        if ([301,302,303,307,308].includes(response.statusCode || 0) && response.headers.location) {
          resolve({redirect:response.headers.location, bytes:Buffer.alloc(0)});
          response.destroy(); return;
        }
        const type = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        const allowed = kind === 'html' ? ['text/html','application/xhtml+xml'] : ['image/jpeg','image/png','image/webp'];
        if (response.statusCode !== 200 || !allowed.includes(type) ||
            !['identity',''].includes(response.headers['content-encoding'] || '') ||
            (kind === 'image' && Number(response.headers['content-length']) > limit)) {
          reject(Error('Unsupported preview response')); response.destroy(); return;
        }
        const chunks:Buffer[] = []; let size = 0;
        response.on('data', (chunk:Buffer) => {
          if (kind === 'html' && size + chunk.length >= limit) {
            chunks.push(chunk.subarray(0,limit-size));
            resolve({bytes:Buffer.concat(chunks)}); response.destroy(); return;
          }
          size += chunk.length;
          if (size > limit) {reject(Error('Preview exceeds size limit')); response.destroy();}
          else chunks.push(chunk);
        });
        response.on('end', () => resolve({bytes:Buffer.concat(chunks)}));
      });
      request.on('error', reject);
      request.end();
    });
    if (!result.redirect) return {url:url.href, bytes:result.bytes};
    url = publicWebsiteUrl(new URL(result.redirect, url).href);
  }
  throw Error('Too many preview redirects');
}
