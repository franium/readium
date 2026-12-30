import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Icon, type IconName } from './Icon'
import { PressableScale } from './PressableScale'
import { Switch } from './Switch'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

/** Rows that belong together, in one card under their title. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View>
      <Text variant="titleLarge" accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: theme.surfaceContainerLow }]}>{children}</View>
    </View>
  )
}

/** A line of a group that opens something, or switches it when it has `checked`, parted from the next by a hairline. */
export function SettingRow({
  icon,
  label,
  detail,
  onPress,
  tone,
  checked,
  last = false,
}: {
  icon: IconName
  label: string
  detail: string
  onPress: () => void
  /** What the detail says is on and working, or asks for attention. */
  tone?: 'active' | 'warning'
  /** Null while it is still being read: the switch waits, rather than flipping on screen. */
  checked?: boolean | null
  last?: boolean
}) {
  const theme = useTheme()
  return (
    <PressableScale
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityState={checked === undefined ? undefined : { checked: checked ?? false, busy: checked === null }}
      accessibilityLabel={`${label}, ${detail}`}
      onPress={onPress}
      pressedScale={1}
      rippleColor={theme.ripple}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.outlineVariant }]}
    >
      <Icon name={icon} color={theme.primary} />
      <View style={styles.flex}>
        <Text variant="titleMedium">{label}</Text>
        <Text
          variant="bodyMedium"
          emphasized={tone === 'active'}
          color={tone === 'warning' ? theme.error : tone === 'active' ? theme.primary : theme.onSurfaceVariant}
        >
          {detail}
        </Text>
      </View>
      {checked === undefined ? <Icon name="chevron_right" /> : checked === null ? <View style={styles.switchSpace} /> : <Switch value={checked} />}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sectionTitle: { paddingBottom: spacing.md },
  switchSpace: { width: 52, height: 32 },
  group: { borderRadius: radius.card, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 72,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
})
