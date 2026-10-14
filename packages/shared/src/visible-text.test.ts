import { describe, expect, it } from 'vitest';

import { VISIBLE_TEXT } from './contract';

describe('VISIBLE_TEXT (names people type)', () => {
  it('accepts emoji sequences copied from the internet', () => {
    for (const title of [
      'Sunday ball ⚽️',
      'Run \u{1F3C3}‍♂️',
      'Family \u{1F468}‍\u{1F469}‍\u{1F467}',
      'England \u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}',
      'Persian می‌خواهم',
    ]) {
      expect(VISIBLE_TEXT.test(title), title).toBe(true);
    }
  });

  it('still refuses control characters, direction overrides and zero-width spaces', () => {
    for (const title of ['tab\there', 'bad ‮evil', 'hidden ⁦x⁩', 'zw​space']) {
      expect(VISIBLE_TEXT.test(title), JSON.stringify(title)).toBe(false);
    }
  });
});
