import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { TeamColour } from '@campus-ball/shared/contract';
import type { PodiumShirtSources } from './PodiumPoster';

const root = existsSync(join(process.cwd(), 'assets', 'result-card')) ? process.cwd() : join(process.cwd(), 'apps/web');
const cache = new Map<TeamColour, Promise<string>>();

/** Exact app art, losslessly decoded to PNG because the OG renderer does not decode WebP. */
export async function loadPodiumShirtSources(colours: readonly TeamColour[]): Promise<PodiumShirtSources> {
  return Object.fromEntries(await Promise.all([...new Set(colours)].map(async colour => {
    let source = cache.get(colour);
    if (!source) {
      source = readFile(join(root, 'assets/result-card/jersey', `${colour}.webp`))
        .then(bytes => sharp(bytes).png().toBuffer()).then(bytes => `data:image/png;base64,${bytes.toString('base64')}`);
      cache.set(colour, source);
      void source.catch(() => cache.delete(colour));
    }
    return [colour, await source];
  })));
}
