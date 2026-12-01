import http from 'node:http';
import net from 'node:net';
import {lookup} from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export function isPublicAddress(address) {
  try {
    const parsed = ipaddr.process(address);
    return parsed.range() === 'unicast';
  } catch { return false; }
}

export function websiteUrl(value) {
  if (typeof value !== 'string' || value.length > 1000) throw Error('Use a public HTTP or HTTPS link.');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) {
    throw Error('Use a public HTTP or HTTPS link on port 80 or 443.');
  }
  return url;
}

export async function publicAddress(hostname, resolver = lookup) {
  const host = hostname.replace(/^\[|\]$/g, '');
  let timeout;
  const addresses = net.isIP(host) ? [{address: host, family: net.isIP(host)}] : await Promise.race([
    resolver(host, {all: true, verbatim: true}),
    new Promise((_, reject) => {timeout = setTimeout(() => reject(Error('DNS lookup timed out.')), 2500);})
  ]).finally(() => clearTimeout(timeout));
  if (!addresses.length || addresses.some(({address}) => !isPublicAddress(address))) throw Error('Use a public website link.');
  return addresses[0];
}

// Every upstream connection uses the validated IP, never a second DNS lookup.
// Chromium sends HTTPS (including subresources) through CONNECT tunnels here.
export async function startPublicProxy() {
  const sockets = new Set();
  let closed = false;
  const track = socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); return socket; };
  const server = http.createServer(async (req, res) => {
    try {
      const url = websiteUrl(req.url);
      if (url.protocol !== 'http:') throw Error('Invalid proxy request.');
      const target = await publicAddress(url.hostname);
      if (closed || res.destroyed) return;
      const headers = {...req.headers, host: url.host};
      delete headers['proxy-authorization'];
      delete headers['proxy-connection'];
      const upstream = http.request({hostname: target.address, family: target.family, port: url.port || 80, path: url.pathname + url.search, method: req.method, headers, agent: false}, response => {
        res.writeHead(response.statusCode || 502, response.headers);
        response.pipe(res);
      });
      upstream.on('socket', track);
      upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      upstream.setTimeout(15000, () => upstream.destroy());
      req.on('aborted', () => upstream.destroy());
      res.on('close', () => upstream.destroy());
      req.pipe(upstream);
    } catch { res.writeHead(403); res.end('Destination blocked'); }
  });
  server.on('connection', track);
  server.on('connect', async (req, client, head) => {
    try {
      const url = websiteUrl('https://' + req.url);
      if (!['', '443', '80'].includes(url.port)) throw Error('Blocked port.');
      const target = await publicAddress(url.hostname);
      if (closed || client.destroyed) return;
      const upstream = track(net.connect({host: target.address, family: target.family, port: Number(url.port || 443)}));
      upstream.setTimeout(15000, () => upstream.destroy());
      upstream.once('connect', () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) upstream.write(head);
        client.pipe(upstream); upstream.pipe(client);
      });
      upstream.on('error', () => client.destroy());
      client.on('error', () => upstream.destroy());
      client.on('close', () => upstream.destroy());
      upstream.on('close', () => client.destroy());
    } catch { client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); }
  });
  server.on('clientError', (_error, socket) => socket.destroy());
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: async () => { closed = true; for (const socket of sockets) socket.destroy(); await new Promise(resolve => server.close(resolve)); }
  };
}
