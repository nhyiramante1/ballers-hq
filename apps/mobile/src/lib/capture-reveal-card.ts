export async function captureRevealCard(element: unknown): Promise<string | Blob> {
  if (!element) throw new Error('The card is not ready yet');
  const { captureRef } = await import('react-native-view-shot');
  return captureRef(element as Parameters<typeof captureRef>[0], {
    format: 'png',
    quality: 1,
    result: 'tmpfile',
    width: 1080,
  });
}
