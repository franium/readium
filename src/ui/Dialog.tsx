import { useEffect, type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button } from './Button'
import { DIALOG_ENTER, DIALOG_EXIT, DIALOG_FROM_Y, DIALOG_TO_Y } from './motion'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

/** Plays the exit, then calls back: the caller unmounts the dialog. */
export type Leave = (then: () => void) => void

type FrameProps = {
  onDismiss: () => void
  onShow?: () => void
  /** The container colour, when it is not the usual one. */
  color?: string
  children: (leave: Leave) => ReactNode
}

/** The window, scrim, surface and motion of every dialog. Mount it only while it is open. */
export function DialogFrame({ onDismiss, onShow, color, children }: FrameProps) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(reduceMotion ? 1 : 0)
  const translateY = useSharedValue(reduceMotion ? 0 : DIALOG_FROM_Y)
  useEffect(() => {
    opacity.set(withTiming(1, DIALOG_ENTER))
    translateY.set(withTiming(0, DIALOG_ENTER))
  }, [opacity, translateY])
  const scrimStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }))
  const dialogStyle = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ translateY: translateY.get() }] }))

  const leaving = useSharedValue(false)
  const leave: Leave = (then) => {
    if (leaving.get()) return
    leaving.set(true)
    if (reduceMotion) return then()
    translateY.set(withTiming(DIALOG_TO_Y, DIALOG_EXIT))
    opacity.set(
      withTiming(0, DIALOG_EXIT, () => {
        scheduleOnRN(then)
      }),
    )
  }
  const dismiss = () => leave(onDismiss)

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
      onShow={onShow}
    >
      {/* A Modal is its own window: gestures inside need their own root. */}
      <GestureHandlerRootView style={styles.window}>
        <KeyboardAvoidingView behavior="padding" style={styles.frame}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.scrim }, scrimStyle]} />
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar" onPress={dismiss} />
          <Animated.View
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: color ?? theme.surfaceContainerHigh }, dialogStyle]}
          >
            {children(leave)}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  )
}

type Props = Omit<FrameProps, 'color'> & { title: string; supporting?: string }

/** M3 basic dialog. */
export function Dialog({ title, supporting, children, ...frame }: Props) {
  const theme = useTheme()
  return (
    <DialogFrame {...frame}>
      {(leave) => (
        <>
          <Text variant="headlineSmall">{title}</Text>
          {supporting ? (
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              {supporting}
            </Text>
          ) : null}
          {children(leave)}
        </>
      )}
    </DialogFrame>
  )
}

/** Asks before something that costs to undo. */
export function ConfirmDialog({
  title,
  supporting,
  confirmLabel,
  onConfirm,
  onDismiss,
}: {
  title: string
  supporting: string
  confirmLabel: string
  onConfirm: () => void
  onDismiss: () => void
}) {
  return (
    <Dialog title={title} supporting={supporting} onDismiss={onDismiss}>
      {(leave) => (
        <View style={dialogActions}>
          <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
          <Button label={confirmLabel} variant="text" onPress={() => leave(onConfirm)} />
        </View>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  window: { flex: 1 },
  frame: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  dialog: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
})

/** The row of buttons that closes a dialog. */
export const dialogActions = styles.actions
