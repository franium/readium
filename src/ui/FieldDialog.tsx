import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import { Button } from './Button'
import { Dialog, dialogActions, type Leave } from './Dialog'
import { Text } from './Text'
import { fontFamily, radius, spacing, typescale, useTheme } from './theme'

type Props = {
  title: string
  supporting?: string
  initial: string
  /** Returns an error message for an invalid value, or null when it can be saved. */
  validate?: (value: string) => string | null
  onSubmit: (value: string) => void
  onDismiss: () => void
  submitLabel?: string
  /** Optional action on the left, such as clearing the value. */
  secondary?: { label: string; onPress: () => void }
  /** Cleans what is typed, such as dropping anything but digits. */
  sanitize?: (value: string) => string
  input?: Pick<TextInputProps, 'keyboardType' | 'maxLength' | 'autoCapitalize' | 'autoComplete'>
}

const KEYBOARD_DELAY_MS = 100

/** M3 basic dialog with one field. Mount it only while it is open. */
export function FieldDialog({ title, supporting, initial, validate, onSubmit, onDismiss, secondary, sanitize, input: inputProps, submitLabel = 'Guardar' }: Props) {
  const theme = useTheme()
  const [text, setText] = useState(initial)
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = (leave: Leave) => {
    const problem = validate?.(text) ?? null
    if (problem) {
      setError(problem)
      return
    }
    leave(() => onSubmit(text))
  }

  return (
    <Dialog
      title={title}
      supporting={supporting}
      onDismiss={onDismiss}
      // autoFocus runs before the dialog window has focus, and then Android keeps the keyboard closed.
      onShow={() => {
        setTimeout(() => input.current?.focus(), KEYBOARD_DELAY_MS)
      }}
    >
      {(leave) => (
        <>
          <TextInput
            ref={input}
            value={text}
            onChangeText={(next) => {
              setText(sanitize ? sanitize(next) : next)
              setError(null)
            }}
            {...inputProps}
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={() => submit(leave)}
            accessibilityLabel={title}
            // See-through: the selected text keeps its own colour on top.
            selectionColor={`${theme.primary}55`}
            cursorColor={theme.primary}
            style={[
              styles.input,
              typescale.headlineSmall,
              { fontFamily: fontFamily.medium, color: theme.onSurface, borderColor: error ? theme.error : theme.primary },
            ]}
          />
          {error ? (
            <Text variant="bodySmall" color={theme.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <View style={dialogActions}>
            {secondary ? (
              <Button label={secondary.label} variant="text" onPress={() => leave(secondary.onPress)} style={styles.secondary} />
            ) : null}
            <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
            <Button label={submitLabel} variant="text" onPress={() => submit(leave)} />
          </View>
        </>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 2,
    borderRadius: radius.xs,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
    fontVariant: ['tabular-nums'],
  },
  secondary: { marginRight: 'auto' },
})
