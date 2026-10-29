import type { ReactElement } from 'react';
import { Share } from 'react-native';
import { beforeEach, expect, it, vi } from 'vitest';

// Persistent hook slots let us exercise focus/blur promises without a native renderer.
const harness = vi.hoisted(() => ({
  state: [] as unknown[], cursor: 0, mode: 'real', focus: () => undefined as void | (() => void),
  referral: vi.fn(), applyReferral: vi.fn(), saved: vi.fn(),
}));
vi.mock('react', async original => {
  const actual = await original<typeof import('react')>();
  return { ...actual,
    useCallback: (callback: unknown) => callback,
    useState: (initial: unknown) => {
      const index = harness.cursor++;
      if (!(index in harness.state)) harness.state[index] = initial;
      return [harness.state[index], (value: unknown) => {
        harness.state[index] = typeof value === 'function' ? value(harness.state[index]) : value;
      }];
    },
  };
});
vi.mock('expo-router', () => ({ router: { push: vi.fn() }, useFocusEffect: (callback: typeof harness.focus) => { harness.focus = callback; } }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ referral: harness.referral, applyReferral: harness.applyReferral }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: harness.mode }) }));
vi.mock('@/lib/pending-referral-store', () => ({ readPendingReferral: () => Promise.resolve('XYZ234'), writePendingReferral: harness.saved }));
import { InviteCodeSection } from './invite-code-section';

const summary = { available: true, code: 'ABC234', qualifiedCount: 12, canApply: true, attributed: false };
function render() { harness.cursor = 0; return InviteCodeSection(); }
function card() {
  const tree = render()!;
  return tree.props.children as ReactElement<{ code: string | null; qualifiedCount: number | null; failed: boolean }>;
}
async function settle() { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }
type Node = ReactElement<{ children?: unknown; accessibilityLabel?: string; label?: string; onPress?(): void; onChange?(value: string): void; onShare?(): void }>;
function find(value: unknown, predicate: (node: Node) => boolean): Node | undefined {
  if (Array.isArray(value)) return value.map(child => find(child, predicate)).find(Boolean);
  if (!value || typeof value !== 'object' || !('props' in value)) return;
  const node = value as Node;
  return predicate(node) ? node : find(node.props.children, predicate);
}
beforeEach(() => { harness.state = []; harness.cursor = 0; harness.mode = 'real'; vi.clearAllMocks(); });

it('reserves a first-load card and retains data through slow focus refreshes and failures', async () => {
  expect(card().props.code).toBeNull();
  harness.referral.mockResolvedValueOnce(summary);
  harness.focus(); await settle();
  expect(card().props.code).toBe('ABC234');
  let resolve!: (value: typeof summary) => void;
  harness.referral.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  harness.focus();
  expect(card().props.code).toBe('ABC234');
  resolve({ ...summary, qualifiedCount: 13 }); await settle();
  expect(card().props.qualifiedCount).toBe(13);
  harness.referral.mockRejectedValueOnce(new Error('offline'));
  harness.focus(); await settle();
  expect(card().props.code).toBe('ABC234');
  expect(card().props.failed).toBe(true);
  expect(harness.referral).toHaveBeenCalledTimes(3);
});

it('ignores a referral response after blur', async () => {
  let resolve!: (value: typeof summary) => void;
  harness.referral.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  render(); const blur = harness.focus();
  blur?.(); resolve(summary); await settle();
  expect(card().props.code).toBeNull();
});

it('keeps attribution collapsed until requested, then saves and clears the pending code', async () => {
  harness.referral.mockResolvedValueOnce(summary);
  render(); harness.focus(); await settle();
  let tree = render();
  expect(find(tree, node => Boolean(node.props.onChange))).toBeUndefined();
  find(tree, node => node.props.accessibilityLabel === 'Have an inviter’s code?')!.props.onPress!();
  tree = render();
  find(tree, node => Boolean(node.props.onChange))!.props.onChange!('XYZ234');
  harness.applyReferral.mockResolvedValueOnce({ ...summary, canApply: false, attributed: true });
  find(render(), node => node.props.label === 'Save inviter')!.props.onPress!();
  await settle();
  expect(harness.applyReferral).toHaveBeenCalledWith({ code: 'XYZ234' });
  expect(harness.saved).toHaveBeenCalledWith(null);
  expect(find(render(), node => Boolean(node.props.onChange))).toBeUndefined();
});

it('shares the real code URL and exposes a selectable fallback on share failure', async () => {
  const share = vi.spyOn(Share, 'share').mockRejectedValueOnce(new Error('unsupported'));
  harness.referral.mockResolvedValueOnce(summary);
  render(); harness.focus(); await settle();
  find(render(), node => Boolean(node.props.onShare))!.props.onShare!(); await settle();
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('ABC234') }));
  expect(harness.state[4]).toContain('ABC234');
  share.mockRestore();
});

it('makes no referral request and renders nothing for guests, or for an unavailable rollout', async () => {
  harness.mode = 'guest';
  expect(render()).toBeNull(); harness.focus();
  expect(harness.referral).not.toHaveBeenCalled();
  harness.mode = 'real'; render();
  harness.referral.mockResolvedValueOnce({ ...summary, available: false, code: null });
  harness.focus(); await settle();
  expect(render()).toBeNull();
});
