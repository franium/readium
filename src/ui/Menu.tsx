import { useRef, useState, type ComponentRef } from 'react'
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { Appear } from './Appear'
import { Icon, type IconName } from './Icon'
import { IconButton } from './IconButton'
import { popupEnter, popupExit, reflow } from './motion'
import { useOverlay } from './Overlay'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

/** `chip` replaces the label on the closed chip, where "Todos" alone would not say of what. */
type Option<T extends string> = { value: T; label: string; chip?: string }

type Props<T extends string> = {
  /** Read before the chosen value, e.g. "Ordenar por". */
  label: string
  value: T | null
  options: readonly Option<T>[]
  onChange: (value: T) => void
  icon?: IconName
  /** On the closed chip, outlined, while `value` is none of the options. */
  placeholder?: string
}

const MENU_WIDTH = 232
const ITEM_HEIGHT = 48

/**
 * A dropdown chip that opens an M3 menu anchored under it; for a single choice that
 * would otherwise spend a whole row of chips.
 */
export function MenuChip<T extends string>({ label, value, options, onChange, icon = 'sort', placeholder = '' }: Props<T>) {
  const theme = useTheme()
  const overlay = useOverlay()
  const window = useWindowDimensions()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const [expanded, setExpanded] = useState(false)
  const current = options.find((option) => option.value === value)
  const ink = current ? theme.onSecondaryContainer : theme.onSurfaceVariant

  const close = () => {
    overlay.hide()
    setExpanded(false)
  }
  const open = () =>
    anchor.current?.measureInWindow((x, y, _width, height) => {
      const left = Math.min(x, window.width - MENU_WIDTH - spacing.gutter)
      setExpanded(true)
      overlay.show(
        <MenuSurface
          label={label}
          value={value}
          options={options}
          top={y + height + spacing.xs}
          left={left}
          originX={x - left}
          onClose={close}
          onChange={onChange}
        />,
        close,
      )
    })

  return (
    <Appear ref={anchor} layout={reflow} collapsable={false} style={styles.anchor}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        accessibilityState={{ expanded }}
        onPress={open}
        hitSlop={8}
        haptic
        rippleColor={theme.ripple}
        style={[styles.chip, current ? { backgroundColor: theme.secondaryContainer, borderColor: theme.secondaryContainer } : { borderColor: theme.outlineVariant }]}
      >
        <Icon name={icon} size={18} color={ink} />
        <Text variant="labelLarge" color={current ? ink : theme.onSurface}>
          {current?.chip ?? current?.label ?? placeholder}
        </Text>
        <Icon name="arrow_drop_down" size={18} color={ink} />
      </PressableScale>
    </Appear>
  )
}

type MenuButtonProps<T extends string> = { label: string; icon: IconName; options: readonly { value: T; label: string }[]; onChoose: (value: T) => void }

/** A round button that opens a menu of actions, its right edge under the button's. */
export function MenuButton<T extends string>({ label, icon, options, onChoose }: MenuButtonProps<T>) {
  const overlay = useOverlay()
  const window = useWindowDimensions()
  const anchor = useRef<ComponentRef<typeof View>>(null)
  const open = () =>
    anchor.current?.measureInWindow((x, y, width, height) => {
      const left = Math.min(x + width - MENU_WIDTH, window.width - MENU_WIDTH - spacing.sm)
      overlay.show(
        <MenuSurface label={label} value={null} options={options} top={y + height + spacing.xs} left={left} originX={x + width - left} onClose={overlay.hide} onChange={onChoose} />,
        overlay.hide,
      )
    })
  return (
    <View ref={anchor} collapsable={false}>
      <IconButton icon={icon} variant="soft" accessibilityLabel={label} onPress={open} />
    </View>
  )
}

function MenuSurface<T extends string>({
  label,
  value,
  options,
  top,
  left,
  originX,
  onClose,
  onChange,
}: Props<T> & { top: number; left: number; /** Where the chip starts, from the menu's left edge. */ originX: number; onClose: () => void }) {
  const theme = useTheme()
  const window = useWindowDimensions()
  return (
    <>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar menú" />
      <Appear
        entering={popupEnter}
        exiting={popupExit}
        accessibilityRole="menu"
        accessibilityLabel={label}
        style={[styles.menu, { top, left, transformOrigin: [originX, 0, 0], maxHeight: window.height - top - spacing.xxl, backgroundColor: theme.surfaceContainer }]}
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
      </Appear>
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
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    borderRadius: radius.lg,
    padding: spacing.xs,
    gap: 2,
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
