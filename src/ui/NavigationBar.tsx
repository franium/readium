import type { BottomTabBarProps } from 'expo-router/tabs'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from './haptics'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { fontFamily, motion, radius, spacing, useTheme } from './theme'

export const TAB_ICONS: Record<string, IconName> = {
  index: 'home',
  library: 'book_2',
  profile: 'person',
}

/** M3 Expressive navigation bar: the active indicator pill grows out from the icon on a spatial spring. */
export function NavigationBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: theme.surfaceContainer, paddingBottom: insets.bottom + spacing.xs }]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index
        const label = descriptors[route.key]?.options.title ?? route.name
        return (
          <Tab
            key={route.key}
            label={label}
            icon={TAB_ICONS[route.name] ?? 'home'}
            focused={focused}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
              if (!focused && !event.defaultPrevented) {
                haptic.tick()
                navigateToTab(route.key)
              }
            }}
          />
        )
      })}
    </View>
  )
}

function Tab({ label, icon, focused, onPress }: { label: string; icon: IconName; focused: boolean; onPress: () => void }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const progress = useSharedValue(focused ? 1 : 0)
  useEffect(() => {
    const target = focused ? 1 : 0
    progress.set(reduceMotion ? target : withSpring(target, motion.defaultSpatial))
  }, [focused, reduceMotion, progress])
  const indicator = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.get() * 2),
    transform: [{ scaleX: 0.4 + 0.6 * progress.get() }],
  }))

  return (
    <PressableScale
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPress={onPress}
      pressedScale={0.92}
      style={styles.tab}
    >
      <View style={styles.iconSlot}>
        <Animated.View style={[styles.indicator, { backgroundColor: theme.secondaryContainer }, indicator]} />
        <Icon
          name={icon}
          size={24}
          filled={focused}
          color={focused ? theme.onSecondaryContainer : theme.onSurfaceVariant}
        />
      </View>
      <Text
        variant="labelMedium"
        color={focused ? theme.onSurface : theme.onSurfaceVariant}
        style={focused && styles.labelActive}
        numberOfLines={1}
      >
        {label}
      </Text>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: spacing.md },
  tab: { flex: 1, alignItems: 'center', gap: spacing.xs, minHeight: 56 },
  iconSlot: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  indicator: { ...StyleSheet.absoluteFill, borderRadius: radius.full },
  labelActive: { fontFamily: fontFamily.bold },
})
