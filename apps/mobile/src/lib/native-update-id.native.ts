import * as Updates from 'expo-updates';

export function nativeUpdateId(): string { return Updates.updateId ?? 'embedded'; }
