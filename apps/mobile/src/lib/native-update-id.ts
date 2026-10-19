/** Metro resolves the native implementation on device; web and Node never load expo-updates. */
export function nativeUpdateId(): string | null { return null; }
