import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
describe('reveal playground removal', () => {
  it.each([
    'apps/mobile/src/app/reveal-preview.tsx',
    'apps/mobile/src/app/after-reveal-qa.tsx',
    'apps/web/src/app/reveal-preview/page.tsx',
    'apps/mobile/src/components/match/reveal-designs.tsx',
    'docs/product/mockups/reveal-podium/build-playground.cjs',
    'docs/product/mockups/reveal-podium/check-playground.cjs',
    'docs/product/mockups/reveal-podium/render.cjs',
  ])('does not publish the old route or mockup tool: %s', path => {
    expect(existsSync(resolve(root, path))).toBe(false);
  });
  it.each(['apps/mobile/src/app/(tabs)/index.tsx', 'apps/mobile/src/app/match/[id].tsx'])('removes preview injection from %s', path => {
    const source = readFileSync(resolve(root, path), 'utf8');
    expect(source).not.toContain('revealPreview');
    expect(source).not.toContain('Preview reveal designs');
    expect(source).not.toContain('Local after-reveal QA');
  });
});
