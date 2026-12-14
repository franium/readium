import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View, type LayoutRectangle } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { haptic } from './haptics'
import { Text } from './Text'
import { motion, spacing, useTheme } from './theme'

export type TabOption<T extends string> = { value: T; label: string; count?: number }

type Props<T extends string> = {
  options: readonly TabOption<T>[]
  value: T
  onChange: (value: T) => void
  accessibilityLabel: string
}

/** M3 indicator: 3dp, rounded on top, as wide as the label (at least 24dp). */
const INDICATOR_HEIGHT = 3
const INDICATOR_MIN_WIDTH = 24

/**
 * M3 primary tabs: equal-width tabs over a full-width divider. The indicator slides under the
 * selected label on a spatial spring (instant under reduced motion) and keeps the label's width.
 */
export function Tabs<T extends string>({ options, value, onChange, accessibilityLabel }: Props<T>) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const [tabs, setTabs] = useState<Record<string, LayoutRectangle>>({})
  const [labels, setLabels] = useState<Record<string, LayoutRectangle>>({})
  const x = useSharedValue(0)
  const width = useSharedValue(0)
  const placed = useSharedValue(false)

  const tab = tabs[value]
  const label = labels[value]
  const targetWidth = label ? Math.max(label.width, INDICATOR_MIN_WIDTH) : null
  const targetX = tab && label && targetWidth !== null ? tab.x + label.x + (label.width - targetWidth) / 2 : null

  useEffect(() => {
    if (targetX === null || targetWidth === null) return
    // First layout appears in place instead of sliding in from the left edge;
    // under reduced motion the indicator always jumps.
    if (!placed.get() || reduceMotion) {
      x.set(targetX)
      width.set(targetWidth)
      placed.set(true)
      return
    }
    x.set(withSpring(targetX, motion.defaultSpatial))
    width.set(withSpring(targetWidth, motion.defaultSpatial))
  }, [targetX, targetWidth, reduceMotion, x, width, placed])

  const indicator = useAnimatedStyle(() => ({
    opacity: placed.get() ? 1 : 0,
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }))

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={[styles.row, { borderBottomColor: theme.outlineVariant }]}
    >
      {options.map((option) => {
        const selected = option.value === value
        const color = selected ? theme.primary : theme.onSurfaceVariant
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.count === undefined ? option.label : `${option.label}, ${option.count}`}
            android_ripple={{ color: theme.ripple }}
            onLayout={(e) => {
              const layout = e.nativeEvent.layout
              setTabs((prev) => ({ ...prev, [option.value]: layout }))
            }}
            onPress={() => {
              if (selected) return
              haptic.tick()
              onChange(option.value)
            }}
            style={styles.tab}
          >
            <View
              style={styles.label}
              onLayout={(e) => {
                const layout = e.nativeEvent.layout
                setLabels((prev) => ({ ...prev, [option.value]: layout }))
              }}
            >
              <Text variant="titleSmall" color={color} numberOfLines={1}>
                {option.label}
              </Text>
              {option.count !== undefined ? (
                <Text variant="labelMedium" color={color} style={styles.count}>
                  {option.count}
                </Text>
              ) : null}
            </View>
          </Pressable>
        )
      })}
      <Animated.View
        pointerEvents="none"
        style={[styles.indicator, { backgroundColor: theme.primary }, indicator]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  label: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  count: { fontVariant: ['tabular-nums'] },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: INDICATOR_HEIGHT,
    borderTopLeftRadius: INDICATOR_HEIGHT,
    borderTopRightRadius: INDICATOR_HEIGHT,
  },
})
