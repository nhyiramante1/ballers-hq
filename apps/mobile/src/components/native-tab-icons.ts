/** SDK 57 native symbols keep these tabs distinct without adding assets to the native bundle. */
export const TAB_ICONS = {
  competitions: {
    sf: { default: 'trophy', selected: 'trophy.fill' },
    md: { default: 'emoji_events', selected: 'emoji_events' },
  },
  account: {
    sf: { default: 'person.crop.circle', selected: 'person.crop.circle.fill' },
    md: { default: 'account_circle', selected: 'account_circle' },
  },
} as const;
