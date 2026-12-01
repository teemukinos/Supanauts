import {chromium} from 'playwright';
import sharp from 'sharp';
import {websiteUrl, publicAddress, startPublicProxy} from './network.mjs';

export async function captureWebsite(value) {
  const url = websiteUrl(value);
  await publicAddress(url.hostname);
  const proxy = await startPublicProxy();
  let browser;
  let expired = false;
  const timer = setTimeout(() => { expired = true; void browser?.close(); }, 23000);
  try {
    browser = await chromium.launch({
      headless: true, chromiumSandbox: true, timeout: 10000,
      proxy: {server: proxy.url, bypass: '<-loopback>'},
      args: ['--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
      // The browser receives no service keys or host account environment.
      env: {PATH: process.env.PATH || '/usr/bin:/bin', HOME: '/tmp', TMPDIR: '/tmp'}
    });
    if (expired) throw Error('Capture timed out.');
    const context = await browser.newContext({viewport: {width: 1440, height: 900}, deviceScaleFactor: 1, reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: false});
    await context.route('**/*', async route => {
      try { websiteUrl(route.request().url()); await route.continue(); }
      catch { await route.abort(); }
    });
    const page = await context.newPage();
    page.on('dialog', dialog => void dialog.dismiss());
    context.on('page', popup => { if (popup !== page) void popup.close(); });
    const response = await page.goto(url.href, {waitUntil: 'domcontentloaded', timeout: 15000});
    if (!response?.ok() || !/text\/html|application\/xhtml\+xml/i.test(response.headers()['content-type'] || '')) throw Error('Website unavailable.');
    await publicAddress(websiteUrl(page.url()).hostname);
    await page.waitForLoadState('load', {timeout: 3000}).catch(() => {});
    await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 1500))]));
    const metadata = await page.evaluate(() => {
      const get = name => [...document.querySelectorAll('meta')].find(el => (el.getAttribute('property') || el.getAttribute('name') || '').toLowerCase() === name)?.getAttribute('content')?.trim() || '';
      return {title: get('og:site_name') || get('application-name') || get('og:title') || document.title,
        description: get('og:description') || get('description') || get('twitter:description')};
    });
    const finalUrl = websiteUrl(page.url());
    const clean = value => value.replace(/\s+/g, ' ').trim();
    const result = {
      title: (clean(metadata.title) || finalUrl.hostname.replace(/^www\./, '')).slice(0, 120),
      description: clean(metadata.description).slice(0, 500),
      demo_url: finalUrl.href, captured_at: new Date().toISOString()
    };
    try {
      const png = await page.screenshot({type: 'png', fullPage: false, animations: 'disabled', timeout: 4000});
      const image = await sharp(png).webp({quality: 82}).toBuffer();
      if (image.length > 2 * 1024 * 1024) throw Error('Screenshot too large.');
      return {...result, image: image.toString('base64')};
    } catch { return {...result, image: null}; }
  } finally {
    clearTimeout(timer);
    await browser?.close();
    await proxy.close();
  }
}
