import { expect, it, vi } from 'vitest';
import { executeTeamOfTheGameShare, teamOfTheGameUrl } from './share-team-of-the-game';

it('uses the image URL on native platforms without an installed image-sharing module', async () => {
  const shareLink = vi.fn();
  expect(await executeTeamOfTheGameShare('match-1', 'dark', { kind: 'link', shareLink })).toBe('image-link');
  expect(shareLink).toHaveBeenCalledWith(teamOfTheGameUrl('match-1', 'dark'));
});

it('resolves the anonymous version only on share, using the selected theme', async () => {
  const download = vi.fn(async () => 'file://team.png'), shareFile = vi.fn(), shareLink = vi.fn();
  expect(await executeTeamOfTheGameShare('match-1', 'light', { kind: 'ios', download, shareFile, shareLink })).toBe('image');
  expect(download).toHaveBeenCalledWith(teamOfTheGameUrl('match-1', 'light'), 'ballers-team-of-the-game.png');
  expect(shareFile).toHaveBeenCalledWith('file://team.png');
  expect(shareLink).not.toHaveBeenCalled();
});

it('shares the downloaded web image and falls back on old-server/download failure', async () => {
  const blob = new Blob(['image']), shareFile = vi.fn(), shareLink = vi.fn();
  expect(await executeTeamOfTheGameShare('match-1', 'dark', { kind: 'web', load: async () => blob, shareFile, shareLink })).toBe('image');
  expect(shareFile).toHaveBeenCalledWith(blob);
  expect(await executeTeamOfTheGameShare('match-1', 'dark', { kind: 'web', load: async () => { throw new Error('404'); }, shareFile, shareLink })).toBe('link');
  expect(shareLink).toHaveBeenCalledOnce();
});

it('does not turn a cancelled share into a second link share', async () => {
  const shareLink = vi.fn();
  await expect(executeTeamOfTheGameShare('match-1', 'dark', { kind: 'web', load: async () => new Blob(),
    shareFile: async () => { throw new Error('AbortError'); }, shareLink })).rejects.toThrow('AbortError');
  expect(shareLink).not.toHaveBeenCalled();
});
