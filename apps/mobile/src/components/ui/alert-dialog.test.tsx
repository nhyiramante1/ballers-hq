import type { ReactElement } from 'react';
import { Modal, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Colors } from '@/constants/theme';
import { ActionButton } from './action-button';
import { AlertDialogSurface, type AlertDialogProps } from './alert-dialog';

const theme = vi.hoisted(() => ({ mode: 'dark' as 'light' | 'dark' }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[theme.mode] };
});

type Element = ReactElement<Record<string, unknown>>;
function nodes(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== 'object') return [];
  const element = node as Element;
  return [element, ...nodes(element.props.children)];
}
const dialog = (props: Partial<AlertDialogProps> & { wide?: boolean; bottomInset?: number; ready?: boolean } = {}) =>
  AlertDialogSurface({ title: 'Title', message: 'Message', wide: false, ...props });
const buttons = (node: unknown) => nodes(node).filter(element => element.type === ActionButton);
const byId = (node: unknown, id: string) => nodes(node).find(element => element.props.testID === id)!;

describe('modern confirmation surface', () => {
  it.each(['dark', 'light'] as const)('uses the theme panel and 24px sheet corners without the old hairline rows (%s)', mode => {
    theme.mode = mode;
    const output = dialog();
    const sheet = StyleSheet.flatten(byId(output, 'alert-dialog-surface').props.style as never);
    expect(sheet).toMatchObject({ backgroundColor: Colors[mode].backgroundElement, width: '100%',
      borderTopLeftRadius: 24, borderTopRightRadius: 24 });
    expect(nodes(output).some(element => StyleSheet.flatten(element.props.style as StyleProp<ViewStyle>)?.borderLeftWidth)).toBe(false);
    theme.mode = 'dark';
  });

  it('centres a bounded card only on wide web and pays the bottom safe area inside the scrollable content', () => {
    const output = dialog({ wide: true, bottomInset: 34 });
    const sheet = StyleSheet.flatten(byId(output, 'alert-dialog-surface').props.style as never);
    expect(sheet).toMatchObject({ maxWidth: 480, borderRadius: 24, borderBottomWidth: 1 });
    const content = nodes(output).find(element => element.props.contentContainerStyle);
    expect(StyleSheet.flatten(content!.props.contentContainerStyle as never)).toMatchObject({ paddingBottom: 34 });
  });

  it('puts the destructive main action first and keeps cancel secondary without changing callbacks', () => {
    const cancel = vi.fn(); const remove = vi.fn();
    const actions = [{ label: 'Keep in history', onPress: cancel },
      { label: 'Remove from history', onPress: remove, emphasis: 'destructive' as const }];
    const rendered = buttons(dialog({ actions }));
    expect(rendered.map(element => [element.props.label, element.props.tone])).toEqual([
      ['Remove from history', 'danger'], ['Keep in history', 'secondary'],
    ]);
    expect(actions[0].label).toBe('Keep in history');
    (rendered[0].props.onPress as () => void)(); expect(remove).toHaveBeenCalledOnce();
    (rendered[1].props.onPress as () => void)(); expect(cancel).toHaveBeenCalledOnce();
  });

  it('stacks preferred choices before cancel and makes a standalone action primary', () => {
    const onPress = vi.fn();
    const rendered = buttons(dialog({ actions: [
      { label: 'Cancel', onPress }, { label: '5 min', onPress, emphasis: 'preferred' },
      { label: '10 min', onPress, emphasis: 'preferred' },
    ] }));
    expect(rendered.map(element => element.props.label)).toEqual(['5 min', '10 min', 'Cancel']);
    expect(rendered.map(element => element.props.tone)).toEqual(['primary', 'primary', 'secondary']);
    expect(buttons(dialog({ actions: [{ label: 'Done', onPress }] }))[0].props.tone).toBe('primary');
    expect(buttons(dialog({ actions: [] }))).toEqual([]);
  });

  it.each([true, false])('guards backdrop, back and accessibility escape with dismissible=%s', dismissible => {
    const onDismiss = vi.fn(); const output = dialog({ dismissible, onDismiss });
    expect(output.type).toBe(Modal);
    (output.props.onRequestClose as () => void)();
    (byId(output, 'dialog-backdrop').props.onPress as (() => void) | undefined)?.();
    (byId(output, 'alert-dialog-surface').props.onAccessibilityEscape as () => void)();
    expect(onDismiss).toHaveBeenCalledTimes(dismissible ? 3 : 0);
    expect(byId(output, 'dialog-backdrop').props).toMatchObject({ accessible: false, focusable: false });
  });

  it('names the modal and keeps invisible entrance actions unavailable to touch and accessibility', () => {
    const output = dialog({ title: 'Remove from history?', ready: false,
      actions: [{ label: 'Remove', emphasis: 'destructive', onPress: vi.fn() }] });
    expect(output.props.accessibilityLabel).toBe('Remove from history?');
    expect(output.props.animationType).toBe('none');
    expect(byId(output, 'alert-dialog-surface').props).toMatchObject({ pointerEvents: 'none',
      accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    expect(buttons(output)[0].props.disabled).toBe(true);
    const heading = nodes(output).find(element => element.props.accessibilityRole === 'header');
    expect(heading!.props).toMatchObject({ accessible: true, accessibilityLabel: 'Remove from history?' });
  });
});
