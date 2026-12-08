import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

// Asset preparation only. The generated files are committed and served statically.
// Uses the same optional image encoder as optimize-home-assets.mjs.
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const publicRoot = new URL('../public/', import.meta.url);
const logo = await sharp(await readFile(new URL('yxstar_logo.png', publicRoot))).trim().png().toBuffer();

async function icon(size, padding = Math.max(1, Math.round(size * .04)), background = { r: 255, g: 255, b: 255, alpha: 0 }) {
  const mark = await sharp(logo).resize(size - padding * 2, size - padding * 2, {
    fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 },
  }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: mark, left: padding, top: padding }]).png().toBuffer();
}

const sizes = [16, 32, 48, 256];
const frames = await Promise.all(sizes.map(size => icon(size)));
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2); // ICO file type.
directory.writeUInt16LE(sizes.length, 4);
let offset = directory.length;
frames.forEach((frame, index) => {
  const entry = 6 + index * 16, size = sizes[index];
  directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});

await Promise.all([
  writeFile(new URL('favicon.ico', publicRoot), Buffer.concat([directory, ...frames])),
  writeFile(new URL('favicon-32x32.png', publicRoot), frames[1]),
  icon(180, 14, '#ffffff').then(bytes => writeFile(new URL('apple-touch-icon.png', publicRoot), bytes)),
  // Preserve the previous SVG URL while replacing its template artwork with the brand logo.
  writeFile(new URL('favicon.svg', publicRoot), `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><image width="256" height="256" href="data:image/png;base64,${frames[3].toString('base64')}"/></svg>\n`),
]);
console.log('Generated branded favicon.ico (16/32/48/256px), 32px PNG, SVG compatibility icon and 180px Apple touch icon.');
