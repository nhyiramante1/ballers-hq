/// <reference types="node" />
import { mkdirSync, writeFileSync } from 'node:fs';
import type { ReactElement } from 'react';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppRegistry } from 'react-native';
import { expect, it, vi } from 'vitest';
import { InviteField } from './invite-field';
import { InviteCodeCard } from './invite-code-card';

vi.mock('expo-symbols', () => ({ SymbolView: () => <span aria-hidden="true">↗</span> }));

it('renders the real signup field and profile row, optionally exporting 393px component previews', () => {
  const noop = () => undefined;
  const views = {
    signup: () => <InviteField value="ABC234" onChange={noop} />,
    profile: () => <InviteCodeCard code="ABC234" qualifiedCount={12} pending={false} onShare={noop} />,
  };
  for (const [name, component] of Object.entries(views)) {
    AppRegistry.registerComponent(name, () => component);
    // React Native's native typings omit React Native Web's documented SSR method.
    const registry = AppRegistry as typeof AppRegistry & {
      getApplication(key: string, options: object): { element: ReactElement; getStyleElement(): ReactElement };
    };
    const { element, getStyleElement } = registry.getApplication(name, {});
    const html = renderToStaticMarkup(element);
    expect(html).toContain(name === 'signup' ? 'Who invited you?' : 'Qualified recruits');
    if (name === 'profile') {
      expect(html).toContain('Copy invite code ABC234');
      expect(html).toContain('Joined a squad with your code');
      expect(html).toContain('>12<');
    }
    expect(html).toContain('ABC234');
    const output = process.env.REFERRAL_REVIEW_DIR;
    if (output) {
      mkdirSync(output, { recursive: true });
      writeFileSync(join(output, `${name}.html`), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${renderToStaticMarkup(getStyleElement())}<style>html,body{margin:0;background:#101713}body{box-sizing:border-box;padding:24px;width:100%;font-family:system-ui}h1{color:#edfff3;font:700 20px system-ui;margin:0 0 24px}</style></head><body><h1>${name === 'signup' ? 'Setup · invite field' : 'Profile · invite code'}</h1>${html}</body></html>`);
    }
  }
});
