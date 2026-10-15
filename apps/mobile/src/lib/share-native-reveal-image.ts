export async function shareNativeRevealImage(uri: string): Promise<void> {
  const sharing = await import('expo-sharing');
  const { releaseCapture } = await import('react-native-view-shot');
  try {
    if (!await sharing.isAvailableAsync()) throw new Error('Image sharing is not available on this device');
    await sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
  } finally {
    releaseCapture(uri);
  }
}
