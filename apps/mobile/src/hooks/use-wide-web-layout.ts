import { Platform, useWindowDimensions } from 'react-native';

import { usesWideWebLayout } from '@/view-models/web-wide-layout';

export function useWideWebLayout(): boolean {
  const { width } = useWindowDimensions();
  return usesWideWebLayout(Platform.OS, width);
}
