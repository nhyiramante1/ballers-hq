export async function shareRevealImage(blob: Blob, kind: 'podium' | 'personal' | 'team-of-the-game'): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], `ballers-${kind}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return 'shared';
  }
  const href = URL.createObjectURL(file);
  try {
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = file.name;
    anchor.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  return 'downloaded';
}
