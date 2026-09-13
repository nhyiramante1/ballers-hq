/**
 * **Native platforms have no HTML drag to suppress.** The web sibling carries the whole fix; this
 * exists so the root layout can render it unconditionally. See `no-native-image-drag.web.tsx`.
 */
export function NoNativeImageDrag() {
  return null;
}
