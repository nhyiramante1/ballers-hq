import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: () => createElement('img', { alt: 'Actual app jersey artwork' }) }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));

import { RevealPersonalCard, RevealPodiumCard } from './reveal-designs';

describe('native reveal designs', () => {
  for (const design of ['a', 'b', 'c'] as const) {
    it(`renders ${design} through app components, not a mockup image`, () => {
      const podium = renderToStaticMarkup(<RevealPodiumCard design={design} />);
      const personal = renderToStaticMarkup(<RevealPersonalCard design={design} />);
      expect(podium.match(/alt="Actual app jersey artwork"/g)).toHaveLength(3);
      for (const nickname of ['THEO', 'MARCUS', 'RILEY']) expect(podium).toContain(nickname);
      expect(podium.match(/Marcus Hale/g)).toHaveLength(1);
      expect(personal.match(/Alex Parker/g)).toHaveLength(2);
      expect(personal.match(/alt="Actual app jersey artwork"/g)).toHaveLength(1);
      for (const text of ['Marcus Hale', 'Theo Brandt', 'Riley Chen', '8.6', '8.1', '7.8', 'Current']) expect(podium).toContain(text);
      for (const text of ['Alex Parker', '7.4', '69', 'AP']) expect(personal).toContain(text);
      expect(personal).not.toContain('From 4 teammates');
      for (const text of ['Current 70', 'Current 73', 'Current 68']) expect(podium).toContain(text);
      expect(podium).not.toContain('/ 100');
      expect(personal).not.toContain('/ 100');
      expect(personal).not.toContain('6.9 / 10');
      expect(podium).not.toContain('reveal-podium');
      expect(personal).not.toContain('data:image');
    });
  }
});
