import { DEMO_AVATAR, demoAvatarUrl } from '@campus-ball/shared/avatar';
import { describe, expect, it } from 'vitest';

import { demoAvatarSource } from './demo-avatar';

describe('demoAvatarSource', () => {
  it('resolves every fictional player to a bundled Metro asset', () => {
    for (const avatar of DEMO_AVATAR) {
      expect(demoAvatarSource(demoAvatarUrl(avatar))).not.toBeNull();
    }
  });

  it('leaves real provider URLs and missing photos alone', () => {
    expect(demoAvatarSource(null)).toBeNull();
    expect(demoAvatarSource('https://example.com/avatar.png')).toBeNull();
  });
});
