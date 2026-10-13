import { describe, expect, it, vi } from 'vitest';

import { browserAlertsCopy, BrowserAlertsSettingView } from './browser-alerts-setting';

vi.mock('@/components/account/settings-group', () => ({
  SettingsRow: ({ title, detail, children }: { title: string; detail: string; children?: unknown }) => ({
    type: 'row', props: { title, detail, children },
  }),
}));
vi.mock('@/components/ui/action-button', () => ({
  ActionButton: ({ label, disabled }: { label: string; disabled?: boolean }) => ({
    type: 'button', props: { label, disabled },
  }),
}));

describe('browser alerts Account setting', () => {
  it('uses the approved explicit prompt and action', () => {
    expect(browserAlertsCopy('offer')).toEqual({
      title: 'Get match alerts in this browser',
      detail: 'Know when a match is called, nearly full, or needs your answer—even when Ballers HQ is closed.',
      action: 'Turn on browser alerts',
    });
  });

  it('does not offer another permission prompt after denial or dismissal', () => {
    expect(browserAlertsCopy('blocked')?.action).toBeUndefined();
    expect(browserAlertsCopy('dismissed')?.action).toBeUndefined();
    expect(browserAlertsCopy('needs-home-screen')).toEqual({
      title: 'Add Ballers HQ to your Home Screen',
      detail: 'Open it from your Home Screen, then return here to turn on browser alerts.',
    });
  });

  it('renders nothing while rollout is disabled and disables an in-flight action', () => {
    expect(BrowserAlertsSettingView({ state: 'hidden', onEnable: vi.fn() })).toBeNull();
    const view = BrowserAlertsSettingView({ state: 'requesting', onEnable: vi.fn() });
    expect(view).not.toBeNull();
    expect(browserAlertsCopy('requesting')?.action).toBe('Asking…');
    expect(view?.props.children.props.disabled).toBe(true);
  });
});
