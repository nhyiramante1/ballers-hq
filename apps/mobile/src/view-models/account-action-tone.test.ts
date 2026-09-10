import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/action-button', () => ({ ActionButton: 'action-button' }));

import { AccountActionButton } from '@/components/account/account-action-button';

describe('account action hierarchy — CV-174', () => {
  it('wires reversible sign-out below irreversible account deletion', () => {
    const render = (action: 'signOut' | 'deleteAccount') => AccountActionButton({
      action,
      label: action,
      onPress: vi.fn(),
    }) as ReactElement<{ tone: string }>;

    expect(render('signOut').props.tone).toBe('warning');
    expect(render('deleteAccount').props.tone).toBe('danger');
  });
});
