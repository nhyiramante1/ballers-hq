import type { ReactNode } from 'react';
import { Modal } from 'react-native';

export function DragPreviewLayer({ children, visible }: { children: ReactNode; visible: boolean }) {
  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent>
      {children}
    </Modal>
  );
}
