import type { ReactNode } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

/**
 * The dragged card, drawn above everything. A `Modal` catches every touch while it is shown, so it must
 * never outlive its drag — owner, 2026-09-30: a drag cut short by the app switcher left it up and the
 * editor looked frozen. The finger doing the dragging belongs to the screen underneath, so any *new*
 * touch landing here (or Android's back button) means the drag is stale: `onStrayTouch` ends it.
 */
export function DragPreviewLayer({
  children,
  visible,
  onStrayTouch,
}: {
  children: ReactNode;
  visible: boolean;
  onStrayTouch?: () => void;
}) {
  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent onRequestClose={onStrayTouch}>
      <View style={StyleSheet.absoluteFill} onTouchStart={onStrayTouch}>
        {children}
      </View>
    </Modal>
  );
}
