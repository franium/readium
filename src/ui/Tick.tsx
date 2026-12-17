import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { Icon } from './Icon'
import { fadeOut, popIn } from './motion'
import { motion, useTheme } from './theme'

/** The mark of a row that can be chosen. The row itself is the checkbox. */
export function Tick({ checked }: { checked: boolean }) {
  const theme = useTheme()
  return (
    <Animated.View entering={popIn} style={styles.slot}>
      <View style={[styles.unchecked, { borderColor: theme.outline }]} />
      {checked ? (
        <Animated.View entering={popIn} exiting={fadeOut(motion.fastEffects)} style={styles.mark}>
          <Icon name="check_circle" size={28} color={theme.primary} filled />
        </Animated.View>
      ) : null}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  slot: { width: 28, height: 28 },
  unchecked: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, margin: 2 },
  mark: { position: 'absolute', top: 0, left: 0 },
})
