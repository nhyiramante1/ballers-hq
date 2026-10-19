import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { usesWideWebLayout } from '@/view-models/web-wide-layout';

export type AlertDialogAction = {
  label: string;
  onPress: () => void;
  emphasis?: 'default' | 'preferred' | 'destructive';
};

export type AlertDialogProps = {
  title: string;
  message?: string;
  footnote?: ReactNode;
  actions?: readonly AlertDialogAction[];
  dismissible?: boolean;
  onDismiss?: () => void;
};

export function AlertDialog(props: AlertDialogProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = usesWideWebLayout(Platform.OS, width);
  const titleRef = useRef<View>(null);
  const titleId = useId();
  const opacity = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  const onShow = useCallback(() => setShown(true), []);

  useEffect(() => {
    let active = true;
    let revealed = false;
    let animation: Animated.CompositeAnimation | undefined;
    const reveal = (reduced: boolean) => {
      if (!active) return;
      clearTimeout(fallback);
      if (reduced) { animation?.stop(); opacity.setValue(1); }
      else if (!revealed) {
        animation = Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true });
        animation.start();
      }
      revealed = true;
      setReady(true);
    };
    const fallback = setTimeout(() => reveal(true), 150);
    void AccessibilityInfo.isReduceMotionEnabled().then(reveal, () => reveal(true));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reveal);
    return () => { active = false; clearTimeout(fallback); animation?.stop(); subscription?.remove(); };
  }, [opacity]);

  useEffect(() => {
    if (!ready || !shown) return;
    const frame = requestAnimationFrame(() => {
      if (!titleRef.current) return;
      if (Platform.OS === 'web') titleRef.current.focus();
      else AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, shown]);

  return <AlertDialogSurface {...props} wide={wide} bottomInset={insets.bottom}
    availableHeight={Math.max(1, height - insets.top - (wide ? Spacing.three * 2 : Spacing.two))}
    titleRef={titleRef} titleId={titleId} opacity={opacity} ready={ready} onShow={onShow} />;
}

export function AlertDialogSurface({ title, message, footnote, actions = [], dismissible = true,
  onDismiss, wide, bottomInset = 0, availableHeight = 800, titleRef, titleId,
  opacity = 1, ready = true, onShow }: AlertDialogProps & {
  wide: boolean;
  bottomInset?: number;
  availableHeight?: number;
  titleRef?: Ref<View>;
  titleId?: string;
  opacity?: Animated.Value | number;
  ready?: boolean;
  onShow?: () => void;
}) {
  const theme = useTheme();
  const cancel = () => { if (dismissible) onDismiss?.(); };
  const main = actions.filter(action => action.emphasis === 'preferred' || action.emphasis === 'destructive');
  const secondary = actions.filter(action => action.emphasis !== 'preferred' && action.emphasis !== 'destructive');
  const ordered = [...main, ...secondary];

  return <Modal visible transparent animationType="none" onRequestClose={cancel} onShow={onShow}
    accessibilityLabel={title} aria-labelledby={titleId}>
    <View style={[styles.backdrop, wide && styles.wideBackdrop]}>
      <Pressable testID="dialog-backdrop" accessible={false} focusable={false} style={StyleSheet.absoluteFill}
        onPress={dismissible ? cancel : undefined} />
      <Animated.View testID="alert-dialog-surface" accessibilityViewIsModal onAccessibilityEscape={cancel}
        accessibilityElementsHidden={!ready} importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
        pointerEvents={ready ? 'auto' : 'none'}
        style={[styles.sheet, wide && styles.card, { opacity, maxHeight: availableHeight,
          backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(bottomInset, Spacing.three) }]}>
          <View style={styles.copy}>
            <View ref={titleRef} nativeID={titleId} accessible accessibilityRole="header" accessibilityLabel={title}
              tabIndex={Platform.OS === 'web' ? -1 : undefined}>
              <ThemedText type="section" style={styles.title}>{title}</ThemedText>
            </View>
            {message !== undefined && <ThemedText themeColor="textSecondary">{message}</ThemedText>}
            {footnote}
          </View>
          {ordered.length > 0 && <View style={styles.actions}>
            {ordered.map((action, index) => <ActionButton key={`${action.label}-${index}`} label={action.label}
              tone={action.emphasis === 'destructive' ? 'danger'
                : action.emphasis === 'preferred' || ordered.length === 1 ? 'primary' : 'secondary'}
              disabled={!ready} onPress={action.onPress} />)}
          </View>}
        </ScrollView>
      </Animated.View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  wideBackdrop: { justifyContent: 'center', padding: Spacing.three },
  sheet: { width: '100%', maxWidth: 600, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, overflow: 'hidden' },
  card: { maxWidth: 480, borderRadius: 24, borderBottomWidth: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  copy: { gap: Spacing.two },
  title: { textAlign: 'left' },
  actions: { gap: Spacing.two },
});
