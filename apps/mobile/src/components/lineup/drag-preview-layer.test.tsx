import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { DragPreviewLayer } from './drag-preview-layer';

type Node = ReactElement<Record<string, unknown> & { children?: unknown }>;

/**
 * Owner, 2026-09-30: a drag cut short by the app switcher left this layer (a `Modal`, which catches
 * every touch) over the editor, and the app looked frozen. Any new touch on it, and Android's back
 * button, must end the stale drag.
 */
describe('DragPreviewLayer (native)', () => {
  it('ends a stale drag on the next touch or the back button', () => {
    const onStrayTouch = vi.fn();
    const layer = DragPreviewLayer({ visible: true, onStrayTouch, children: null }) as Node;
    expect(layer.props.onRequestClose).toBe(onStrayTouch);
    const surface = layer.props.children as Node;
    expect(surface.props.onTouchStart).toBe(onStrayTouch);
  });
});
