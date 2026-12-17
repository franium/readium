import { StyleSheet, View } from 'react-native'
import { Button } from './Button'
import { Dialog, dialogActions } from './Dialog'
import { haptic } from './haptics'
import { Icon } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Props<T extends string> = {
  title: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  onDismiss: () => void
}

/** One choice out of a few, for a setting: picking one applies it and closes. */
export function ChoiceDialog<T extends string>({ title, options, value, onChange, onDismiss }: Props<T>) {
  const theme = useTheme()
  return (
    <Dialog title={title} onDismiss={onDismiss}>
      {(leave) => (
        <>
          <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.options}>
            {options.map((option) => {
              const selected = option.value === value
              return (
                <PressableScale
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={option.label}
                  pressedScale={0.97}
                  rippleColor={theme.ripple}
                  onPress={() => {
                    haptic.tick()
                    leave(() => {
                      onDismiss()
                      if (!selected) onChange(option.value)
                    })
                  }}
                  style={[styles.option, selected && { backgroundColor: theme.secondaryContainer }]}
                >
                  <Text variant="bodyLarge" color={selected ? theme.onSecondaryContainer : theme.onSurface} style={styles.label}>
                    {option.label}
                  </Text>
                  {selected ? <Icon name="check" size={20} color={theme.onSecondaryContainer} /> : null}
                </PressableScale>
              )
            })}
          </View>
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
          </View>
        </>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  options: { gap: 2 },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  label: { flex: 1 },
})
