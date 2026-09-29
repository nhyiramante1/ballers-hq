import type { SocialPlatform } from '@campus-ball/shared/contract';

/**
 * **The social handle names its platform — owner, 2026-09-26 (C3, option 2).** Snapchat stays the
 * default and first choice: it is how most squads reach each other, and a missing platform on an
 * older record means Snapchat.
 */
export type NamedSocialPlatform = NonNullable<SocialPlatform>;

export const SOCIAL_PLATFORM_OPTIONS: readonly { value: NamedSocialPlatform; label: string }[] = [
  { value: 'snapchat', label: 'Snapchat' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'x', label: 'X' },
  { value: 'other', label: 'Other' },
] as const;

export function socialPlatformLabel(platform: SocialPlatform | null | undefined): string {
  switch (platform ?? 'snapchat') {
    case 'instagram': return 'Instagram';
    case 'x': return 'X';
    case 'other': return 'Social';
    default: return 'Snapchat';
  }
}
