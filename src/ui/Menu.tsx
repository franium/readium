import { useRef, useState, type ComponentRef } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import Animated, { useReducedMotion, type EntryExitAnimationFunction } from 'react-native-reanimated'
import { withSpring } from 'react-native-reanimated'
import { Icon, type IconName } from './Icon'
import { useOverlay } from './Overlay'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { motion, radius, spacing, useTheme } from './theme'

/** `chip` replaces the label on the closed chip, where "Todos" alone would not say of what. */
type Option<T extends string> = { value: T; label: string; chip?: string }

type Props<T extends string> = {
  /** Read before the chosen value, e.g. "Ordenar por". */
  label: string
  value: T
  options: readonly Option<T>[]
  onChange: (value: T) => void
  icon?: IconName
}

const MENU_WIDTH = 232
const ITEM_HEIGHT = 48

/** M3 Expressive menu grows out of its anchor: vertical scale with the spatial spring, fade without bounce. */
const menuEnter: EntryExitAnimationFunction = () => {
  'worklet'
  return {
    initialValues: { opacity: 0, transform: [{ scaleY: 0.6 }, { translateY: -8 }] },
    animations: {
      opacity: withSpring(1, motion.defaultEffects),
      transform: [{ scaleY: withSpring(1, motion.defaultSpatial) }, { translateY: withSpring(0, motion.defaultSpatial) }],
    },
  }
}

/**
 * A dropdown chip that opens an M3 menu anchored under it; for a single choice that
 * would otherwise spend a whole row of chips.
 */
export function MenuChip<T extends string>({ label, value, options, onChange, icon = 'sort' }: Props<T>) {
  const theme = useTheme()
  const overlay = useOverlay()
  const window = useWindowDimensions()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const [expanded, setExpanded] = useState(false)
  const current = options.find((option) => option.value === value)

  const close = () => {
    overlay.hide()
    setExpanded(false)
  }
  const open = () =>
    anchor.current?.measureInWindow((x, y, _width, height) => {
      const left = Math.min(x, window.width - MENU_WIDTH - spacing.lg)
      setExpanded(true)
      overlay.show(
        <MenuSurface
          label={label}
          value={value}
          options={options}
          top={y + height + spacing.xs}
          left={left}
          onClose={close}
          onChange={onChange}
        />,
        close,
      )
    })

  return (
    <View ref={anchor} collapsable={false} style={styles.anchor}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        accessibilityState={{ expanded }}
        onPress={open}
        hitSlop={8}
        haptic
        rippleColor={theme.ripple}
        style={[styles.chip, { backgroundColor: theme.secondaryContainer }]}
      >
        <Icon name={icon} size={18} color={theme.onSecondaryContainer} />
        <Text variant="labelLarge" color={theme.onSecondaryContainer}>
          {current?.chip ?? current?.label}
        </Text>
        <Icon name="arrow_drop_down" size={18} color={theme.onSecondaryContainer} />
      </PressableScale>
    </View>
  )
}

function MenuSurface<T extends string>({
  label,
  value,
  options,
  top,
  left,
  onClose,
  onChange,
}: Props<T> & { top: number; left: number; onClose: () => void }) {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const window = useWindowDimensions()
  return (
    <>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar menú" />
      <Animated.View
        entering={reduceMotion ? undefined : menuEnter}
        accessibilityRole="menu"
        accessibilityLabel={label}
        style={[styles.menu, { top, left, maxHeight: window.height - top - spacing.xxl, backgroundColor: theme.surfaceContainer }]}
      >
        <ScrollView>
        {options.map((option) => {
          const selected = option.value === value
          return (
            <PressableScale
              key={option.value}
              accessibilityRole="menuitem"
              accessibilityState={{ selected }}
              pressedScale={0.97}
              rippleColor={theme.ripple}
              onPress={() => {
                onClose()
                onChange(option.value)
              }}
              style={[styles.item, selected && { backgroundColor: theme.secondaryContainer }]}
            >
              <Text variant="labelLarge" color={selected ? theme.onSecondaryContainer : theme.onSurface} style={styles.itemLabel}>
                {option.label}
              </Text>
              {selected ? <Icon name="check" size={20} color={theme.onSecondaryContainer} /> : null}
            </PressableScale>
          )
        })}
        </ScrollView>
      </Animated.View>
    </>
  )
}

const styles = StyleSheet.create({
  anchor: { alignSelf: 'flex-start' },
  chip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.sm,
  },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderRadius: radius.lg,
    padding: spacing.xs,
    gap: 2,
    transformOrigin: 'top',
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.18)',
  },
  item: {
    height: ITEM_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  itemLabel: { flex: 1 },
})
