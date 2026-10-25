import { afterEach, expect, it, vi } from 'vitest';
import { RecruitingHomeHint } from './recruiting-announcement';
import { RecruitingHomeShortcut, RecruitingUnseenDot } from './recruiting-home-entry';

const runtime = vi.hoisted(() => ({ focus: [] as Array<() => void | (() => void)>, start: vi.fn(), stop: vi.fn() }));
vi.mock('react', async original => ({ ...await original<typeof import('react')>(),
  useRef: (current: unknown) => ({ current }), useCallback: (callback: unknown) => callback,
}));
vi.mock('expo-router', () => ({ router: {}, useFocusEffect: (callback: () => void | (() => void)) => { runtime.focus.push(callback); } }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ danger: '#ff3333', primary: '#77dd88', backgroundElement: '#223322' }) }));
vi.mock('@/lib/recruiting-dot-pulse', () => ({ startRecruitingDotPulse: runtime.start }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real' }) }));
afterEach(() => { runtime.focus = []; vi.clearAllMocks(); });

it('uses the real shortcut component for the popup example and preserves its open action', () => {
  const onOpen = vi.fn();
  const hint = RecruitingHomeHint({ onOpen });
  const chip = hint.props.children[0];
  expect(chip.type).toBe(RecruitingHomeShortcut);
  expect(chip.props).toMatchObject({ unseen: true, animateBadge: false, onPress: onOpen });
  RecruitingHomeShortcut(chip.props).props.onPress();
  expect(onOpen).toHaveBeenCalledOnce();
});
it('never starts a pulse or preference listener for the static popup badge, even when focused', () => {
  RecruitingUnseenDot({ animate: false });
  expect(runtime.focus[0]!()).toBeUndefined();
  expect(runtime.start).not.toHaveBeenCalled();
});
it('keeps the real Home badge pulse and cleanup enabled by default', () => {
  runtime.start.mockReturnValue(runtime.stop);
  RecruitingUnseenDot();
  const cleanup = runtime.focus[0]!();
  expect(runtime.start).toHaveBeenCalledOnce();
  cleanup?.(); expect(runtime.stop).toHaveBeenCalledOnce();
});
