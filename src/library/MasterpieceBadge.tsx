import { StyleSheet, View } from 'react-native'
import { Icon } from '@/ui/Icon'
import { radius, useTheme } from '@/ui/theme'

/** The gold crown on the cover of a masterpiece, for a corner of whatever holds the cover. Its book says it to screen readers. */
export function MasterpieceBadge({ size }: { size: number }) {
  const theme = useTheme()
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={[styles.badge, { width: size, height: size, right: -size / 5, bottom: -size / 5, backgroundColor: theme.award, borderColor: theme.surface }]}
    >
      <Icon name="crown" size={Math.round(size * 0.6)} filled color={theme.onAward} />
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: radius.full },
})
