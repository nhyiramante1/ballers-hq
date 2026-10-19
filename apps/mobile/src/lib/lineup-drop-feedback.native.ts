/** A successful placement, not pickup/hover/cancellation. Old binaries safely lack this module. */
export function lineupDropFeedback(): void {
  void import('expo-haptics').then(haptics => haptics.impactAsync(haptics.ImpactFeedbackStyle.Light))
    .catch(() => undefined);
}
