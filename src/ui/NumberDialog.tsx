import { useRef, useState, type ComponentRef } from 'react'
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Button } from './Button'
import { enterUp } from './motion'
import { Text } from './Text'
import { radius, spacing, typescale, useTheme } from './theme'

type Props = {
  title: string
  supporting?: string
  initial: number | null
  /** Returns an error message for an invalid value, or null when it can be saved. */
  validate: (value: number) => string | null
  onSubmit: (value: number) => void
  onDismiss: () => void
  /** Optional action on the left, such as clearing the value. */
  secondary?: { label: string; onPress: () => void }
}

const KEYBOARD_DELAY_MS = 100

/** M3 basic dialog with one numeric field. Mount it only while it is open. */
export function NumberDialog({ title, supporting, initial, validate, onSubmit, onDismiss, secondary }: Props) {
  const theme = useTheme()
  const [text, setText] = useState(initial === null ? '' : String(initial))
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const value = Number(text)
    const problem = text.trim() === '' || !Number.isInteger(value) ? 'Escribe un número entero.' : validate(value)
    if (problem) {
      setError(problem)
      return
    }
    onSubmit(value)
  }

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onDismiss}
      // autoFocus runs before the dialog window has focus, and then Android keeps the keyboard closed.
      onShow={() => {
        setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      <KeyboardAvoidingView behavior="padding" style={[styles.scrim, { backgroundColor: theme.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Cerrar" onPress={onDismiss} />
        <Animated.View
          entering={enterUp()}
          accessibilityViewIsModal
          style={[styles.dialog, { backgroundColor: theme.surfaceContainerHigh }]}
        >
          <Text variant="headlineSmall">{title}</Text>
          {supporting ? (
            <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
              {supporting}
            </Text>
          ) : null}
          <TextInput
            ref={input}
            value={text}
            onChangeText={(next) => {
              setText(next.replace(/[^\d]/g, ''))
              setError(null)
            }}
            keyboardType="number-pad"
            selectTextOnFocus
            maxLength={6}
            returnKeyType="done"
            onSubmitEditing={submit}
            accessibilityLabel={title}
            selectionColor={theme.primary}
            cursorColor={theme.primary}
            style={[
              styles.input,
              typescale.headlineSmall,
              { color: theme.onSurface, borderColor: error ? theme.error : theme.primary },
            ]}
          />
          {error ? (
            <Text variant="bodySmall" color={theme.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {secondary ? (
              <Button label={secondary.label} variant="text" onPress={secondary.onPress} style={styles.secondary} />
            ) : null}
            <Button label="Cancelar" variant="text" onPress={onDismiss} />
            <Button label="Guardar" variant="text" onPress={submit} />
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: spacing.xl },
  dialog: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg },
  input: {
    borderWidth: 2,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
    fontVariant: ['tabular-nums'],
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  secondary: { marginRight: 'auto' },
})
