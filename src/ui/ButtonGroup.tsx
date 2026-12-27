import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from 'react-native-reanimated'
import { Appear } from './Appear'
import { haptic } from './haptics'
import { Icon, type IconName } from './Icon'
import { popIn } from './motion'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { motion, radius, spacing, useTheme } from './theme'

export type ButtonGroupOption<T extends string> = {
  value: T
  label: string
  /** What a screen reader says, when the label alone does not tell. */
  accessibilityLabel?: string
  count?: number
  /** Shown while it is the chosen one. */
  icon?: IconName
  /** Another way to choose it: holding it, or tapping it once chosen. The label says what it does. */
  more?: { label: string; onPress: () => void }
}

type Props<T extends string> = {
  options: readonly ButtonGroupOption<T>[]
  value: T | null
  onChange: (value: T) => void
  accessibilityLabel: string
}

/** A capsule with a few options: the chosen one sits in a dark pill that springs open. */
export function ButtonGroup<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const theme = useTheme()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[styles.group, { backgroundColor: theme.surfaceContainerLow }]}>
      {options.map((option) => (
        <Segment
          key={option.value}
          option={option}
          selected={option.value === value}
          onPress={() => {
            if (option.value !== value) {
              haptic.tick()
              onChange(option.value)
            } else if (option.more) {
              haptic.tick()
              option.more.onPress()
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
  onPress,
}: {
  option: ButtonGroupOption<T>
  selected: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const progress = useDerivedValue(() => withSpring(selected ? 1 : 0, motion.fastSpatial))
  const pill = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
    transform: [{ scaleX: 0.8 + 0.2 * progress.value }],
  }))
  const more = option.more
  const showMore = more && (() => {
    haptic.confirm()
    more.onPress()
  })
  const fg = selected ? theme.onPrimary : theme.onSurfaceVariant

  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.pill, { backgroundColor: theme.primary }, pill]} />
      <PressableScale
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={option.accessibilityLabel ?? (option.count === undefined ? option.label : `${option.label}, ${option.count}`)}
        onPress={onPress}
        onLongPress={showMore}
        accessibilityActions={more ? [{ name: 'longpress', label: more.label }] : undefined}
        onAccessibilityAction={showMore}
        pressedScale={0.94}
        rippleColor={theme.ripple}
        style={styles.pressable}
      >
        {option.icon && selected ? (
          <Appear entering={popIn}>
            <Icon name={option.icon} size={18} filled color={fg} />
          </Appear>
        ) : null}
        <Text variant="labelLarge" color={fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.label}>
          {option.label}
        </Text>
        {option.count !== undefined ? (
          <Text variant="figure" color={fg} style={styles.count}>
            {option.count}
          </Text>
        ) : null}
      </PressableScale>
    </View>
  )
}

/** The minimum touch target: the segments are the page's primary control. */
const HEIGHT = 48

const styles = StyleSheet.create({
  group: { flexDirection: 'row', borderRadius: radius.full },
  segment: { flex: 1 },
  pill: { position: 'absolute', top: spacing.xs, right: spacing.xs, bottom: spacing.xs, left: spacing.xs, borderRadius: radius.full },
  pressable: {
    minHeight: HEIGHT,
    borderRadius: radius.full,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  label: { flexShrink: 1 },
  count: { opacity: 0.8 },
})
