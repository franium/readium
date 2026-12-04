import * as Haptics from 'expo-haptics'

/** Android haptic primitives; failures (unsupported device) are ignored on purpose. */
export const haptic = {
  tap: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Virtual_Key).catch(() => {}),
  confirm: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm).catch(() => {}),
  tick: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick).catch(() => {}),
  toggle: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Toggle_On).catch(() => {}),
}
