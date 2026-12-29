import { readdirSync, statSync } from 'node:fs';

function needsBuild() {
  const previous = statSync('dist/index.html', { throwIfNoEntry: false });
  if (!previous) return true;
  const files = [
    'index.html', 'vite.config.mjs', 'package-lock.json', 'scripts/assets.mjs',
    'public/duck.svg', 'public/reader.svg', 'public/manifest.webmanifest',
    ...readdirSync('src', { recursive: true }).map(file => `src/${file}`)
  ];
  return files.some(file => statSync(file).mtimeMs > previous.mtimeMs);
}

if (!process.argv.includes('--if-needed') || needsBuild()) {
  console.log('Building StudyDuck web assets…');
  await import('./assets.mjs');
  const { build } = await import('vite');
  await build();
}
