import { createMockApi } from '@campus-ball/shared/mock';
import type { VenueChange } from '@campus-ball/shared/contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/components/lineup/one-side-pitch', () => ({ OneSidePitch: () => null }));
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: () => null }));
vi.mock('@/hooks/use-pitch-style', () => ({ usePitchStyle: () => ['flat', vi.fn()] }));
import { VenueChangeNotice } from './venue-change-notice';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { buildSharePayload } from '@/lib/share-match';
const change: VenueChange = { changedAt: '2026-10-20T21:00:00Z', actorName: 'Host',
  from: { id: 'from', name: 'Old pitch' }, to: { id: 'to', name: 'New pitch' } };

describe('location notices in real components', () => {
  it('shows the new venue and change time on the match notice and both Home card layouts, hiding at full time', async () => {
    const api = createMockApi();
    const [listed] = await api.listMatches();
    const source = await api.getMatch(listed.id);
    const now = new Date('2026-10-20T21:30:00Z');
    const match = { ...source, status: 'live' as const, kickoffAt: '2026-10-20T21:00:00Z',
      endedAt: null, durationMin: 90, latestVenueChange: change };
    const markup = renderToStaticMarkup(<VenueChangeNotice match={match} now={now} />);
    expect(markup).toContain('Location changed to'); expect(markup).toContain('New pitch'); expect(markup).toContain('Changed');
    vi.useFakeTimers(); vi.setSystemTime(now);
    try {
      for (const wideHome of [false, true]) {
        const home = renderToStaticMarkup(<SquadNextMatch match={match} viewerId={null} onPress={() => {}} wideHome={wideHome} />);
        expect(home).toContain('Location changed to'); expect(home).toContain('New pitch');
      }
    } finally { vi.useRealTimers(); }
    expect(renderToStaticMarkup(<VenueChangeNotice match={match} now={new Date('2026-10-20T22:30:00Z')} />)).toBe('');
    expect(renderToStaticMarkup(<VenueChangeNotice match={{ ...match, endedAt: now.toISOString() }} now={now} />)).toBe('');
    expect(renderToStaticMarkup(<VenueChangeNotice match={{ ...match, latestVenueChange: null }} now={now} />)).toBe('');
  });

  it('cache-busts the shared match image after a location move', async () => {
    const [match] = await createMockApi().listMatches();
    const before = buildSharePayload(match);
    const after = buildSharePayload({ ...match, venue: { ...match.venue, name: 'New pitch' }, latestVenueChange: change });
    expect(after.cardUrl).not.toBe(before.cardUrl);
    expect(new URL(after.cardUrl).searchParams.get('location')).toContain(match.venue.id);
    expect(after.message).toContain('New pitch');
  });
});
