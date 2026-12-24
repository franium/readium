import { StyleSheet, View } from 'react-native'
import { Appear } from './Appear'
import { Icon } from './Icon'
import { fadeOut, popIn } from './motion'
import { motion, useTheme } from './theme'

/** The mark of a row that can be chosen. The row itself is the checkbox. */
export function Tick({ checked }: { checked: boolean }) {
  const theme = useTheme()
  return (
    <Appear entering={popIn} style={styles.slot}>
      <View style={[styles.unchecked, { borderColor: theme.outline }]} />
      {checked ? (
        <Appear entering={popIn} exiting={fadeOut(motion.fastEffects)} style={styles.mark}>
          <Icon name="check_circle" size={28} color={theme.primary} filled />
        </Appear>
      ) : null}
    </Appear>
  )
}

const styles = StyleSheet.create({
  slot: { width: 28, height: 28 },
  unchecked: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, margin: 2 },
  mark: { position: 'absolute', top: 0, left: 0 },
})
