import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const root = existsSync(join(process.cwd(), 'assets', 'result-card')) ? process.cwd() : join(process.cwd(), 'apps/web');
const sources = new Map<'light' | 'dark', Promise<string>>();

/** The app's exact turf, decoded at its original dimensions since Satori cannot read WebP. */
export function loadGameTeamTurfSource(theme: 'light' | 'dark'): Promise<string> {
  let source = sources.get(theme);
  if (!source) {
    source = readFile(join(root, 'assets/result-card', `pitch-turf-${theme}.webp`))
      .then(bytes => sharp(bytes).png().toBuffer()).then(bytes => `data:image/png;base64,${bytes.toString('base64')}`);
    sources.set(theme, source);
    void source.catch(() => sources.delete(theme));
  }
  return source;
}
