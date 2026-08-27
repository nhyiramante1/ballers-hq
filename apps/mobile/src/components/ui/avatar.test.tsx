import { demoAvatarUrl, DEMO_AVATAR } from '@campus-ball/shared/avatar';
import type { ReactElement } from 'react';
import { Image } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundSelected: '#222222',
    border: '#333333',
  }),
}));

import { Avatar } from './avatar';
import { demoAvatarSource } from './demo-avatar';

type AvatarOutput = ReactElement<{
  children: ReactElement<{ source?: unknown }>;
}>;

describe('Avatar image source', () => {
  it('renders a bundled source for a demo avatar reference', () => {
    const avatarUrl = demoAvatarUrl(DEMO_AVATAR[0]);
    const output = Avatar({ displayName: 'Marcus Hale', avatarUrl }) as AvatarOutput;

    expect(output.props.children.type).toBe(Image);
    expect(output.props.children.props.source).toBe(demoAvatarSource(avatarUrl));
  });

  it('keeps provider avatar URLs on the remote image path', () => {
    const avatarUrl = 'https://example.com/avatar.png';
    const output = Avatar({ displayName: 'Provider Player', avatarUrl }) as AvatarOutput;

    expect(output.props.children.type).toBe(Image);
    expect(output.props.children.props.source).toEqual({ uri: avatarUrl });
  });
});
