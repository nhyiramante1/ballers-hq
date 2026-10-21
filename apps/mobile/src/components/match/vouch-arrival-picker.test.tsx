import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
const seams = vi.hoisted(() => ({ dialog: null as Record<string, unknown> | null }));
vi.mock('expo-symbols', () => ({ SymbolView: 'symbol-view' }));
vi.mock('@/hooks/use-theme', async () => { const { Colors } = await import('@/constants/theme'); return { useTheme: () => Colors.dark }; });
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: (props: Record<string, unknown>) => { seams.dialog = props; return props.footnote; } }));
import { VouchArrivalPicker } from './vouch-arrival-picker';
afterEach(() => vi.useRealTimers());
const match = { kickoffAt: '2026-10-20T20:00:00Z', durationMin: 60, squad: { timezone: 'America/New_York' } } as MatchDetail;
const base = { displayName: 'Danny', checkedInAt: null } as MatchPlayer;
describe('arrival picker', () => {
  it('labels an early arrival honestly and submits now instead of a future planned time', () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-20T20:10:00Z'));
    const submit = vi.fn();
    const html = renderToStaticMarkup(<VouchArrivalPicker match={match} player={{ ...base, arrangedArrivalAt: '2026-10-20T20:30:00Z' }} onSubmit={submit} onCancel={vi.fn()} />);
    expect(html).toContain('Now (arrived early)');
    (seams.dialog!.actions as { onPress(): void }[])[1]!.onPress();
    expect(submit).toHaveBeenCalledWith({ arrivedAt: '2026-10-20T20:10:00.000Z' });
  });
  it.each([false, true])('offers planned-or-kickoff and Pick a time, submits an arrival rather than tap time (planned=%s)', planned => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-20T22:00:00Z'));
    const player = { ...base, arrangedArrivalAt: planned ? '2026-10-20T20:30:00Z' : null }, submit = vi.fn();
    const html = renderToStaticMarkup(<VouchArrivalPicker match={match} player={player} onSubmit={submit} onCancel={vi.fn()} />);
    expect(seams.dialog?.title).toBe('When did they get there?');
    expect(html).toContain(planned ? 'Planned arrival' : 'At kickoff (on time)'); expect(html).toContain('Pick a time');
    const actions = seams.dialog!.actions as { onPress(): void }[]; actions[1]!.onPress();
    expect(submit).toHaveBeenCalledWith({ arrivedAt: planned ? '2026-10-20T20:30:00.000Z' : '2026-10-20T20:00:00.000Z' });
  });
  it('opens a correction with the recorded squad-local clock', () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-20T22:00:00Z'));
    const html = renderToStaticMarkup(<VouchArrivalPicker match={match} player={{ ...base, checkedInAt: '2026-10-20T20:15:00Z' }} correcting onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(html).toContain('Actual arrival time'); expect(html).toContain('16:15');
  });
});
