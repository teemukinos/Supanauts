import http from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {captureWebsite} from './capture.mjs';
import {websiteUrl, publicAddress} from './network.mjs';

const token = process.env.CAPTURE_WORKER_TOKEN;
if (!token || token.length < 32) throw Error('CAPTURE_WORKER_TOKEN must contain at least 32 characters.');
let active = false;
const server = http.createServer(async (req, res) => {
  const reply = (status, data) => { res.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(data)); };
  const supplied = Buffer.from(req.headers.authorization || '');
  const expected = Buffer.from(`Bearer ${token}`);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return reply(401, {error: 'Unauthorized'});
  if (req.method !== 'POST' || req.url !== '/capture') return reply(404, {error: 'Not found'});
  if (active) return reply(503, {error: 'Capture worker busy'});
  active = true;
  try {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 4096) return reply(413, {error: 'Request too large'}); chunks.push(chunk); }
    let url;
    try { url = websiteUrl(JSON.parse(Buffer.concat(chunks).toString()).url); await publicAddress(url.hostname); }
    catch { return reply(400, {error: 'Use a public HTTP or HTTPS website link.'}); }
    reply(200, await captureWebsite(url.href));
  } catch { reply(502, {error: 'Preview unavailable'}); }
  finally { active = false; }
});
server.requestTimeout = 5000;
server.headersTimeout = 5000;
server.listen(Number(process.env.PORT || 3020), process.env.CAPTURE_BIND || '127.0.0.1', () => console.log('Capture worker ready'));
