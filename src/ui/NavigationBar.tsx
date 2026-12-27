import { useRouter } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/tabs'
import { useEffect, useState, type ReactNode } from 'react'
import { Keyboard, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from './haptics'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { fontFamily, motion, radius, spacing, useTheme } from './theme'

export const TABS = [
  { name: 'index', title: 'Inicio', icon: 'home', href: '/' },
  { name: 'search', title: 'Buscar', icon: 'search', href: '/search' },
  { name: 'library', title: 'Biblioteca', icon: 'book_2', href: '/library' },
  { name: 'groups', title: 'Grupos', icon: 'collections_bookmark', href: '/groups' },
] as const satisfies { name: string; title: string; icon: IconName; href: string }[]

/** Whether the keyboard is up. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true))
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false))
    return () => {
      shown.remove()
      hidden.remove()
    }
  }, [])
  return typing
}

/** The navigation bar of the tabs. */
export function NavigationBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const typing = useTyping()
  // Only on Buscar, where the results need the room.
  if (typing && state.routes[state.index]?.name === 'search') return null
  return (
    <Bar>
      {state.routes.map((route, index) => {
        const tab = TABS.find(({ name }) => name === route.name)
        if (!tab) return null
        const focused = state.index === index
        return (
          <Tab
            key={route.key}
            label={tab.title}
            icon={tab.icon}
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
    </Bar>
  )
}

/** The same bar on a page above the tabs: every tab, the active one too, leaves the page for it. */
export function PageNavigationBar({ active }: { active: (typeof TABS)[number]['name'] }) {
  const router = useRouter()
  const typing = useTyping()
  // It would sit on top of the keyboard and take the room of the text being written.
  if (typing) return null
  return (
    <Bar>
      {TABS.map(({ name, title, icon, href }) => (
        <Tab
          key={name}
          label={title}
          icon={icon}
          focused={name === active}
          onPress={() => {
            haptic.tick()
            router.dismissTo(href)
          }}
        />
      ))}
    </Bar>
  )
}

function Bar({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: theme.surfaceContainerLow, borderColor: theme.outlineVariant, paddingBottom: insets.bottom + spacing.xs }]}
    >
      {children}
    </View>
  )
}

/** M3 Expressive tab: the active indicator pill grows out from the icon on a spatial spring. */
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
        <Animated.View style={[styles.indicator, { backgroundColor: theme.primaryContainer }, indicator]} />
        <Icon
          name={icon}
          size={24}
          filled={focused}
          color={focused ? theme.onPrimaryContainer : theme.onSurfaceVariant}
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
  bar: { flexDirection: 'row', paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', gap: spacing.xs, minHeight: 56 },
  iconSlot: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center' },
  indicator: { ...StyleSheet.absoluteFill, borderRadius: radius.full },
  labelActive: { fontFamily: fontFamily.bold },
})
