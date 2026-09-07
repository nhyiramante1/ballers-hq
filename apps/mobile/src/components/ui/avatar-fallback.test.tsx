import type { ReactElement } from 'react';
import { Image } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ backgroundSelected: '#222', border: '#333', textSecondary: '#999' }),
}));
// The bundled art is Metro-owned; this stands in for a bundle where it did not resolve.
vi.mock('./demo-avatar', () => ({ demoAvatarSource: () => null }));

import { Avatar } from './avatar';

function findByType(node: unknown, type: unknown): ReactElement | null {
  if (Array.isArray(node)) {
    for (const child of node) { const f = findByType(child, type); if (f) return f; }
    return null;
  }
  if (node === null || typeof node !== 'object') return null;
  const el = node as ReactElement<{ children?: unknown }>;
  if (el.type === type) return el;
  return findByType(el.props?.children, type);
}
function text(node: unknown): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(text).join('');
  if (node === null || typeof node !== 'object') return '';
  return text((node as ReactElement<{ children?: unknown }>).props?.children);
}

/**
 * **CV-159.** A `demo-avatar:` reference whose art fails to resolve used to reach the URI branch,
 * handing a loader a scheme it cannot fetch — which draws neither image nor initials.
 */
describe('Avatar falls back to initials when demo art does not resolve', () => {
  it('never hands a demo-avatar: reference to the URI loader', () => {
    const out = Avatar({ displayName: 'Sam Whitaker', avatarUrl: 'demo-avatar:sam-whitaker' });
    const image = findByType(out, Image) as ReactElement<{ source?: { uri?: string } }> | null;

    expect(image).toBeNull();
    expect(text(out)).toBe('SW');
  });

  /**
   * **The case the first version missed.** An id this build does not recognise is the only way a
   * demo reference can genuinely fail to resolve — a recognised one with no asset is a compile
   * error twice over. Guarding on `demoAvatarFromUrl` armed the impossible branch and left this
   * one falling through to the loader.
   */
  it('falls back for an UNRECOGNISED demo id, which is the case that can actually happen', () => {
    const out = Avatar({ displayName: 'Nobody Known', avatarUrl: 'demo-avatar:not-a-real-player' });
    const image = findByType(out, Image) as ReactElement<{ source?: { uri?: string } }> | null;

    expect(image).toBeNull();
    expect(text(out)).toBe('NK');
  });

  it('still uses the URI loader for a real remote avatar', () => {
    const out = Avatar({ displayName: 'Real Person', avatarUrl: 'https://example.test/a.png' });
    const image = findByType(out, Image) as ReactElement<{ source?: { uri?: string } }> | null;

    expect(image?.props.source?.uri).toBe('https://example.test/a.png');
  });
});
