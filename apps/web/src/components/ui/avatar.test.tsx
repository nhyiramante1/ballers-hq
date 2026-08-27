import { demoAvatarUrl } from '@campus-ball/shared/avatar';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Avatar } from './avatar';

describe('Avatar', () => {
  it('keeps initials on web for a mobile-only bundled demo avatar', () => {
    const html = renderToStaticMarkup(
      <Avatar displayName="Marcus Hale" avatarUrl={demoAvatarUrl('marcus-hale')} />,
    );

    expect(html).toContain('MH');
    expect(html).not.toContain('<img');
  });

  it('still renders provider photos as remote images', () => {
    const html = renderToStaticMarkup(
      <Avatar displayName="Marcus Hale" avatarUrl="https://example.com/avatar.png" />,
    );

    expect(html).toContain('<img');
    expect(html).toContain('https://example.com/avatar.png');
  });
});
