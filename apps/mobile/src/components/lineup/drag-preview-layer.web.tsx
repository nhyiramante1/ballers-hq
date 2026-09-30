import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

// The web layer never catches touches (`pointer-events: none`), so it has no stray-touch recovery to do.
export function DragPreviewLayer({ children, visible }: { children: ReactNode; visible: boolean; onStrayTouch?: () => void }) {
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
