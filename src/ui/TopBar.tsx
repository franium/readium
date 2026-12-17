import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { interpolateColor, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconButton } from './IconButton'
import { Text } from './Text'
import { MAX_BAR_TEXT_SCALE, SCROLLED_UNDER, spacing, TOP_BAR_HEIGHT, useTheme } from './theme'

type Props = {
  title: string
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
export function TopBar({ title, onBack, scrollY, trailing, prominent = false, below }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const bar = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(scrollY.get(), [0, SCROLLED_UNDER], [theme.surface, theme.surfaceContainer]),
  }))
  return (
    <Animated.View style={[{ paddingTop: insets.top }, bar]}>
      <View style={[styles.row, prominent && styles.prominent]}>
        <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={onBack} variant={prominent ? 'soft' : 'standard'} />
        <Text
          variant={prominent ? 'headlineSmall' : 'titleLarge'}
          emphasized={prominent}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
          style={styles.title}
        >
          {title}
        </Text>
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
