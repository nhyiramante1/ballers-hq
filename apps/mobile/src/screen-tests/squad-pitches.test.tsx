import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SquadVenue } from '@campus-ball/shared/contract';
const seams = vi.hoisted(() => ({ dialog: null as Record<string, unknown> | null }));
vi.mock('expo-symbols', () => ({ SymbolView: 'symbol-view' }));
vi.mock('@/hooks/use-theme', async () => { const { Colors } = await import('@/constants/theme'); return { useTheme: () => Colors.dark }; });
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: (props: Record<string, unknown>) => { seams.dialog = props; return null; } }));
import { SquadPitchesContent } from '@/components/squad/squad-pitches';
const venues = [
  { id: 'own', name: 'North Training Field', area: 'North Campus', addedByDisplayName: 'Mante', canRemove: true },
  { id: 'other', name: 'Riverside Court', area: 'South Campus', addedByDisplayName: 'Danny', canRemove: false },
] as SquadVenue[];
const props = { squadName: 'Riverside FC', venues, confirming: null, onAdd: vi.fn(), onRemove: vi.fn(), onConfirm: vi.fn(), onCancel: vi.fn() };
describe('squad pitches member and manager content', () => {
  it.each([false, true])('renders names, areas, attribution and only permitted removals (wide=%s)', wide => {
    const member = renderToStaticMarkup(<SquadPitchesContent {...props} wide={wide} />);
    expect(member).toContain('North Campus'); expect(member).toContain('Added by Mante');
    expect(member).toContain('Add pitch'); expect(member).toContain('Remove North Training Field');
    expect(member).not.toContain('Remove Riverside Court');
    const manager = renderToStaticMarkup(<SquadPitchesContent {...props} venues={venues.map(row => ({ ...row, canRemove: true }))} wide={wide} />);
    expect(manager).toContain('Remove Riverside Court');
  });
  it('uses the shared dialog with explicit destructive confirmation and preservation copy', () => {
    renderToStaticMarkup(<SquadPitchesContent {...props} confirming={venues[0]!} />);
    expect(seams.dialog).toMatchObject({ title: 'Remove pitch?', message: expect.stringContaining('Existing and upcoming matches keep this location.') });
    const actions = seams.dialog!.actions as { label: string; emphasis?: string; onPress(): void }[];
    expect(actions.map(row => row.label)).toEqual(['Keep pitch', 'Remove pitch']);
    expect(actions[1]?.emphasis).toBe('destructive');
    actions[0]!.onPress(); expect(props.onCancel).toHaveBeenCalled(); expect(props.onConfirm).not.toHaveBeenCalled();
    actions[1]!.onPress(); expect(props.onConfirm).toHaveBeenCalledOnce();
  });
  it('gives an empty squad an add action and a useful first-pitch message', () => {
    const empty = renderToStaticMarkup(<SquadPitchesContent {...props} venues={[]} />);
    expect(empty).toContain('Your first pitch'); expect(empty).toContain('Add pitch');
  });
});
