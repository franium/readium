import { BlurTargetView, BlurView } from 'expo-blur'
import { createContext, useContext, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { useTheme } from './theme'

/** Blurring is slow before Android 12, and expo-blur would paint a haze instead: there a dialog only dims the app. */
const CAN_BLUR = Platform.OS !== 'android' || Platform.Version >= 31

type Target = RefObject<ComponentRef<typeof View> | null>

/** The app, which a dialog blurs behind it. Null inside a dialog: one on top of another only dims it. */
const TargetContext = createContext<Target | null>(null)

/** Holds the pages of the app, for the dialogs to blur them. */
export function BackdropTarget({ children }: { children: ReactNode }) {
  const target = useRef<ComponentRef<typeof View> | null>(null)
  return (
    <TargetContext.Provider value={target}>
      <BlurTargetView ref={target} style={styles.fill}>
        {children}
      </BlurTargetView>
    </TargetContext.Provider>
  )
}

/** For what a dialog holds. */
export function InsideDialog({ children }: { children: ReactNode }) {
  return <TargetContext.Provider value={null}>{children}</TargetContext.Provider>
}

/** What a dialog leaves behind it: the app, blurred and dimmed. */
export function Backdrop({ progress }: { progress: SharedValue<number> }) {
  const theme = useTheme()
  const target = useContext(TargetContext)
  const visible = useAnimatedStyle(() => ({ opacity: progress.get() }))
  return (
    // The opacity goes on a view around the blur: an animated BlurView passes it to the view inside it.
    <Animated.View style={[StyleSheet.absoluteFill, visible]}>
      {target && CAN_BLUR ? (
        <BlurView
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={40}
          tint={theme.isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }]} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
