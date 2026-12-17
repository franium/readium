import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { motion, radius, spacing, useTheme } from './theme'

export type ButtonGroupOption<T extends string> = { value: T; label: string; icon?: IconName; count?: number }

type Props<T extends string> = {
  options: readonly ButtonGroupOption<T>[]
  value: T | null
  onChange: (value: T) => void
  accessibilityLabel: string
}

/**
 * M3 Expressive connected button group (small, 40dp): the selected segment morphs from 8dp
 * inner corners to a full pill on a fast spatial spring and takes the tonal selected colours.
 */
export function ButtonGroup<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.row}>
      {options.map((option, index) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          first={index === 0}
          last={index === options.length - 1}
          onPress={() => {
            if (option.value !== value) {
              haptic.tick()
              onChange(option.value)
            }
          }}
        />
      ))}
    </View>
  )
}

function Segment<T extends string>({
  option,
  selected,
  first,
  last,
  onPress,
}: {
  option: ButtonGroupOption<T>
  selected: boolean
  first: boolean
  last: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const progress = useDerivedValue(() => withSpring(selected ? 1 : 0, motion.fastSpatial))
  // Not radius.full: Android shrinks every corner in proportion when two on a side exceed it.
  const outer = HEIGHT / 2
  const inner = radius.sm
  const shape = useAnimatedStyle(() => {
    const lerp = (from: number) => from + (outer - from) * progress.value
    return {
      borderTopLeftRadius: first ? outer : lerp(inner),
      borderBottomLeftRadius: first ? outer : lerp(inner),
      borderTopRightRadius: last ? outer : lerp(inner),
      borderBottomRightRadius: last ? outer : lerp(inner),
    }
  })
  const fg = selected ? theme.onSecondaryContainer : theme.onSurfaceVariant

  return (
    <Animated.View
      style={[
        styles.segment,
        { backgroundColor: selected ? theme.secondaryContainer : theme.surfaceContainerHigh },
        shape,
      ]}
    >
      <PressableScale
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={option.count === undefined ? option.label : `${option.label}, ${option.count}`}
        onPress={onPress}
        pressedScale={0.94}
        rippleColor={theme.ripple}
        style={styles.pressable}
      >
        {selected && option.icon ? <Icon name="check" size={18} color={fg} /> : null}
        <Text variant="labelLarge" color={fg} numberOfLines={1}>
          {option.label}
        </Text>
        {option.count !== undefined ? (
          <Text variant="labelMedium" color={fg} style={styles.count}>
            {option.count}
          </Text>
        ) : null}
      </PressableScale>
    </Animated.View>
  )
}

/** The minimum touch target: the segments are the page's primary control. */
const HEIGHT = 48

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  segment: { flex: 1, overflow: 'hidden' },
  pressable: {
    minHeight: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  count: { opacity: 0.8, fontVariant: ['tabular-nums'] },
})
