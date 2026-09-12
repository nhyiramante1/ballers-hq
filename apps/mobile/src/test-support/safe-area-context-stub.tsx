import { createContext, type ComponentProps, type PropsWithChildren } from 'react';
import { View } from 'react-native';

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 } as const;
const ZERO_FRAME = { x: 0, y: 0, width: 0, height: 0 } as const;

/**
 * Node cannot import the native safe-area package, so mobile-fast substitutes this zero-inset
 * surface. It deliberately removes device cut-outs, status bars, home indicators, and layout
 * measurement: a test using this stub may prove composition and copy, never safe-area layout.
 */
export function SafeAreaView({ children, ...props }: PropsWithChildren<ComponentProps<typeof View>>) {
  return <View {...props}>{children}</View>;
}

/** See `SafeAreaView`: this provider supplies no measured native frame or inset behaviour. */
export function SafeAreaProvider({ children }: PropsWithChildren) {
  return children;
}

export const SafeAreaInsetsContext = createContext(ZERO_INSETS);
export const SafeAreaFrameContext = createContext(ZERO_FRAME);
export const initialWindowMetrics = { frame: ZERO_FRAME, insets: ZERO_INSETS };
export const useSafeAreaInsets = () => ZERO_INSETS;
export const useSafeAreaFrame = () => ZERO_FRAME;
