import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';

// Asset preparation only; sharp is an optional dependency of the installed Next
// package. Production serves the checked-in WebP files without runtime encoding.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const root = new URL('../public/media/home-portal/', import.meta.url);
let originalBytes = 0, webpBytes = 0;
for (const name of ['leads', 'leads-agent', 'leads-crawler', 'leads-crawler-ai', 'leads-spider-ai', 'webmaster', 'website', 'social', 'tools', 'account', 'digital', 'technical']) {
  const source = await readFile(new URL(name + '.png', root));
  const output = await sharp(source).webp({ quality: 86, alphaQuality: 100, effort: 6 }).toBuffer();
  await writeFile(new URL(name + '.webp', root), output);
  originalBytes += source.length;
  webpBytes += output.length;
  console.log(`${name}: ${source.length} → ${output.length} bytes`);
}
console.log(`Homepage icons: ${originalBytes} → ${webpBytes} bytes (${(100 - webpBytes / originalBytes * 100).toFixed(1)}% smaller). Original PNGs retained.`);
