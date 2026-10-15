import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Hermes on build 20 has no ES2023 copying array methods. `toSorted` in the result-card prefetch
 * threw inside the Home load and showed "Could not load your matches" (2026-10-15). Node and the
 * web have them, so no other test notices.
 */
const FORBIDDEN = /\.(toSorted|toReversed|toSpliced|findLast|findLastIndex)\(/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name: string) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('app code runs on Hermes', () => {
  it('uses no ES2023 array methods Hermes lacks', () => {
    const roots = [join(process.cwd(), 'apps', 'mobile', 'src'), join(process.cwd(), 'packages', 'shared', 'src')];
    const offenders = roots.flatMap(sources).filter((file) => FORBIDDEN.test(readFileSync(file, 'utf8')));
    expect(roots.flatMap(sources).length).toBeGreaterThan(100);
    expect(offenders).toEqual([]);
  });
});
