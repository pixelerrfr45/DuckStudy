import { copyFile, mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const logo = await readFile('public/duck.svg');
for (const [name, size, scale] of [['icon-192', 192, .85], ['icon-512', 512, .85], ['maskable', 512, .69], ['apple-touch-icon', 180, .83]]) {
  const input = await sharp(logo, { density: 700 }).resize(Math.round(size * scale)).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: '#fff3bb' } })
    .composite([{ input, gravity: 'center' }]).png().toFile(`public/${name}.png`);
}
await mkdir('public/ocr', { recursive: true });
for (const path of [
  'tesseract.js/dist/worker.min.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js', '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
]) await copyFile(`node_modules/${path}`, `public/ocr/${path.split('/').pop()}`);
