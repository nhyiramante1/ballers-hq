import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const account = readFileSync(
  join(process.cwd(), 'apps', 'mobile', 'src', 'app', 'account.tsx'),
  'utf8',
);

describe('account sign-out navigation', () => {
  it('lets the experience reset unmount the product tree and redirect centrally', () => {
    const start = account.indexOf('const leaveToChoices');
    const end = account.indexOf('async function save', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const callback = account.slice(start, end);
    expect(callback).toContain('returnToChoices();');
    expect(callback).not.toMatch(/router\.(?:dismissAll|replace)|postSessionNavigation/);
  });
});
