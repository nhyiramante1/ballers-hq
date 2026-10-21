import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('expo-router', () => ({ router: { push } }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});

import { FeedbackEntry } from './feedback-entry';

describe('feedback entry points', () => {
  it.each(['profile', 'home'] as const)('renders the %s entry and routes to the existing feedback screen', placement => {
    const entry = FeedbackEntry({ placement });
    const markup = renderToStaticMarkup(entry);

    expect(markup).toContain(`data-testid="${placement}-feedback"`);
    expect(markup).toContain('role="link"');
    expect(markup).toContain('aria-label="Send feedback"');
    expect(markup).toContain(placement === 'profile'
      ? 'Found a bug or have an idea? Tell us.' : 'Something off or missing?');
    push.mockClear();
    entry.props.onPress();
    expect(push).toHaveBeenCalledExactlyOnceWith('/feedback');
  });
});
