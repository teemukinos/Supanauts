import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {captureWebsite} from './capture.mjs';

const assets = new URL('../site/public/project-previews/', import.meta.url);
await mkdir(assets, {recursive: true});
const projects = [];
for (const [slug, title, source] of [
  ['skene', 'Skene', 'https://www.skene.ai/'],
  ['a-dope-cli', 'A dope CLI', 'https://www.adopecli.com/'],
  ['jeeve', 'Jeeve', 'https://www.jeeve.io/']
]) {
  const result = await captureWebsite(source);
  if (!result.image || !result.description) throw Error(`Incomplete capture: ${slug}`);
  await writeFile(new URL(`${slug}.webp`, assets), Buffer.from(result.image, 'base64'));
  projects.push({slug, title, description: result.description, demo_url: result.demo_url,
    homepage_image: `/project-previews/${slug}.webp`, captured_at: result.captured_at, source_url: source});
  console.log(`Captured ${slug}: ${Buffer.from(result.image, 'base64').length} bytes`);
}
await writeFile(new URL('../site/lib/owner-project-previews.json', import.meta.url), JSON.stringify(projects, null, 2) + '\n');
console.log(`Saved ${projects.length} homepage previews in ${fileURLToPath(assets)}`);
