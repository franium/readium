import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton } from './IconButton'
import { Text } from './Text'
import { MAX_BAR_TEXT_SCALE, spacing, TOP_BAR_HEIGHT, useTheme } from './theme'

type Props = {
  title: string
  /** What the page belongs to, small under the title. */
  subtitle?: string
  onBack: () => void
  /** Scroll offset of the content below: the bar tints once it scrolls under. */
  scrollY: SharedValue<number>
  trailing?: ReactNode
  /** For a page that leads to others: a larger title, and Back in a circle on the gutter. */
  prominent?: boolean
  /** Pinned under the title, such as a view selector. */
  below?: ReactNode
}

/** M3 small top app bar with Back, for pages opened on top of the tabs. */
export function TopBar({ title, subtitle, onBack, scrollY, trailing, prominent = false, below }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  // The colour of the page all the way, scrolled or not: a bar that tints reads as a jump, more so at night.
  const bar = { backgroundColor: theme.surface }
  return (
    <Animated.View style={[{ paddingTop: insets.top }, bar]}>
      <View style={[styles.row, prominent && styles.prominent]}>
        <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={onBack} variant={prominent ? 'soft' : 'standard'} />
        <View style={styles.title}>
          <Text
            variant={prominent ? 'headlineSmall' : 'titleLarge'}
            emphasized={prominent}
            accessibilityRole="header"
            numberOfLines={1}
            // With large text a title shrinks a little before it is cut.
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1} maxFontSizeMultiplier={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing}
      </View>
      {below ? <View style={styles.below}>{below}</View> : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  row: { height: TOP_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
  prominent: { gap: spacing.md, paddingHorizontal: spacing.gutter },
  title: { flex: 1 },
  below: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: spacing.md },
})
