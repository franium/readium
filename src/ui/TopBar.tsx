import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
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
}

/** M3 small top app bar with Back, for pages opened on top of the tabs. */
export function TopBar({ title, onBack, scrollY, trailing }: Props) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const bar = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(scrollY.get(), [0, SCROLLED_UNDER], [theme.surface, theme.surfaceContainer]),
  }))
  return (
    <Animated.View style={[styles.bar, { paddingTop: insets.top, height: insets.top + TOP_BAR_HEIGHT }, bar]}>
      <IconButton icon="arrow_back" accessibilityLabel="Volver" onPress={onBack} />
      <Text
        variant="titleLarge"
        accessibilityRole="header"
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_BAR_TEXT_SCALE}
        style={styles.title}
      >
        {title}
      </Text>
      {trailing}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
  title: { flex: 1 },
})
