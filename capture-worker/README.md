# Homepage capture worker

This separate Node service renders a public website in a fresh, headless Chromium session. The Next.js app sends only the submitted URL. The worker returns the page's product name, description, final URL, capture time and a base64 WebP screenshot of its first 1440 × 900 viewport. It never receives member cookies, Supabase keys or account profiles.

## Local setup

Use Node 24 or newer. From this directory:

```sh
npm ci
npx playwright install chromium
export CAPTURE_WORKER_TOKEN="$(openssl rand -hex 32)"
npm start
```

Configure the app with `CAPTURE_WORKER_URL=http://127.0.0.1:3020` and the same `CAPTURE_WORKER_TOKEN`. Keep that token server-side. The worker binds to loopback by default. `PORT` and `CAPTURE_BIND` override the listen address. Never expose an unauthenticated browser debugging endpoint.

`POST /capture` requires `Authorization: Bearer <token>` and JSON `{ "url": "https://example.com/" }`. Success returns `{title, description, demo_url, captured_at, image}`. `image` is base64 WebP or `null` when metadata succeeded but the screenshot failed. Invalid destinations return 400, incorrect credentials 401, a busy worker 503, and capture failure 502. The app preserves a submission when capture is unavailable and shows an explicit preview-unavailable state; submitting its URL again retries.

## Isolation and limits

- Chromium runs with its sandbox enabled, a fresh context and a minimal environment. No existing browser profiles or app credentials are mounted.
- All browser HTTP/HTTPS traffic uses a loopback proxy. It resolves every destination and rejects non-public IPv4, IPv6 and mapped IPv4 addresses. Upstream sockets connect to the validated IP, preventing a second DNS lookup from rebinding to an internal address. Redirects and subresources use the same proxy. QUIC, service workers and non-proxied WebRTC are disabled.
- URLs may use only HTTP/HTTPS and ports 80/443, without embedded credentials. DNS lookups, navigation and screenshots have bounded deadlines. Browser capture closes after 23 seconds; the app waits at most 27 seconds. Images are limited to 2 MB; app-side decoding verifies dimensions and format before storage.
- One capture runs at a time. Busy responses are explicit; there is no hidden queue or automatic replay. The app limits each member to five submissions per hour before capture and checks ownership before editing.

## Production setup is separate

The Dockerfile packages Chromium and its Linux dependencies. Run as the provided unprivileged user on an isolated host, with a read-only filesystem, writable bounded `/tmp`, process/memory/CPU limits and a runtime policy that permits Chromium's sandbox user namespaces. Do not solve sandbox failures by disabling the sandbox or running privileged. Restrict outbound traffic to public internet destinations at the host firewall as defense in depth. Do not mount personal files, app secrets or cloud instance credentials. Place an HTTPS ingress in front of `/capture` and supply the worker token through the host's secret store.

Provisioning that host and setting production app environment variables require separate authorization. The container configuration has not been validated on a production host. No provider, account, deployment, scheduled job or remote test workflow is created here.

## Storage and publication

The app registers screenshots as existing `image/webp` media, uploads them to `community-quarantine`, and includes the media ID in the project revision's `media` array. The optional JSON payload field `homepage_image` points to `/api/media/<id>`; `preview_status` is `ready` or `unavailable`. Existing media access rules keep pending screenshots private and expose them only with an approved revision. Withdrawal revokes public access. No database migration or public bucket is needed.

A confirmed database rejection removes the newly uploaded object. A failed upload can leave an unused private media registration; it grants no public access. An unconfirmed database response must be reconciled before removing an uploaded object because the revision may have saved successfully.

## Owner projects

`npm run capture-owners` refreshes the three explicitly authorized public sites, writes images to `site/public/project-previews/`, and saves source URLs, capture times and metadata in `site/lib/owner-project-previews.json`. Owner-provided names remain concise. These assets represent the actual homepages, not generated artwork or favicons. Public visitors never trigger capture.
