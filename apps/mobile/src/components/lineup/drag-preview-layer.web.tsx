import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function DragPreviewLayer({ children, visible }: { children: ReactNode; visible: boolean }) {
  if (!visible || typeof document === 'undefined') return null;
  return createPortal(
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        pointerEvents: 'none',
      }}>
      {children}
    </div>,
    document.body,
  );
}
