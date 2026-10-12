import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    primary: '#0a0', onPrimary: '#fff', warning: '#fa0', border: '#777',
    textSecondary: '#555',
  }),
}));

import { ThemedText } from '@/components/themed-text';
import { RsvpBadge } from './rsvp-badge';

describe('RsvpBadge', () => {
  it("makes the unanswered state explicitly about the viewer", () => {
    const output = RsvpBadge({
      match: {
        status: 'filling',
        viewer: { rsvp: null, attendance: 'unknown' },
      },
    }) as ReactElement<{ children: ReactElement<{ children: string }> }>;

    expect(output.props.children.props.children).toBe("You haven't answered");
  });

  it("labels a confirmed overflow viewer as in and on the bench", () => {
    const output = RsvpBadge({
      match: {
        status: 'locked',
        viewer: { rsvp: 'in', attendance: 'unknown', isOnBench: true },
      },
    }) as ReactElement<{ children: ReactElement<{ children: string }> }>;

    expect(output.props.children.type).toBe(ThemedText);
    expect(output.props.children.props.children).toBe("You're in · on the bench");
  });
});
