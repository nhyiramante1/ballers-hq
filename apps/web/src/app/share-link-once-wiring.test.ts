import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE_SRC = join(process.cwd(), 'apps', 'mobile', 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/**
 * **A copied share pastes one link (owner, 2026-10-05).** The app's share messages already contain the
 * link; passing it again as `url` makes iOS give the share sheet two items, so Copy pasted the link twice.
 */
describe('share sheets carry the link once', () => {
  it('no Share.share call in the app passes the same share as both a message and url', () => {
    const calls = sourceFiles(MOBILE_SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/Share\.share\(\{[^}]*\}/g)].map((m) => `${file}: ${m[0]}`),
    );
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) {
      // The result card shares an image FILE plus one line of text carrying the link (owner,
      // 2026-10-14): two different items, one link. Only that exact call is exempt.
      if (/result-card-share\.tsx: Share\.share\(\{ title: '[^']*', message: caption, url: uri \}/.test(call)) continue;
      expect(call.includes('message:') && call.includes('url:')).toBe(false);
    }
  });
});
