import { useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { useNow } from '@/ui/useNow'

const FIRST_YEAR = 1900
const YEAR_HEIGHT = 48
/** The half row at the end shows that the list goes on. */
const YEARS_SHOWN = 5.5

type Props = {
  /** The year it was read, or null when nobody remembers. */
  onChoose: (year: number | null) => void
  onDismiss: () => void
}

/** Asks when a book was read, for the ones without an exact day. */
export function FinishedWhen({ onChoose, onDismiss }: Props) {
  const [choosing, setChoosing] = useState(false)
  const year = new Date(useNow()).getFullYear()

  if (choosing) return <YearDialog latest={year} onChoose={onChoose} onDismiss={onDismiss} />
  return (
    <Dialog title="¿Cuándo lo leíste?" supporting="El día exacto lo puedes poner después, en Terminado." onDismiss={onDismiss}>
      {(leave) => (
        <>
          <View style={styles.options}>
            <Button label={`En ${year}, sin día exacto`} variant="tonal" onPress={() => leave(() => onChoose(year))} />
            <Button label={`El año pasado, en ${year - 1}`} variant="tonal" onPress={() => leave(() => onChoose(year - 1))} />
            <Button label="Otro año" variant="tonal" onPress={() => leave(() => setChoosing(true))} />
            <Button label="No recuerdo cuándo" variant="tonal" onPress={() => leave(() => onChoose(null))} />
          </View>
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
          </View>
        </>
      )}
    </Dialog>
  )
}

/** Every year from the latest back, in a list that scrolls: a tap chooses one. */
function YearDialog({ latest, onChoose, onDismiss }: { latest: number; onChoose: (year: number) => void; onDismiss: () => void }) {
  const theme = useTheme()
  const years = Array.from({ length: latest - FIRST_YEAR + 1 }, (_, index) => latest - index)
  return (
    <Dialog title="¿En qué año lo leíste?" onDismiss={onDismiss}>
      {(leave) => (
        <>
          <FlatList
            data={years}
            keyExtractor={String}
            getItemLayout={(_, index) => ({ length: YEAR_HEIGHT, offset: YEAR_HEIGHT * index, index })}
            style={styles.years}
            renderItem={({ item }) => (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={String(item)}
                pressedScale={0.97}
                rippleColor={theme.ripple}
                onPress={() => {
                  haptic.tick()
                  leave(() => onChoose(item))
                }}
                style={styles.year}
              >
                <Text variant="bodyLarge">{item}</Text>
              </PressableScale>
            )}
          />
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onDismiss)} />
          </View>
        </>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  options: { gap: spacing.sm },
  years: { height: YEAR_HEIGHT * YEARS_SHOWN, flexGrow: 0 },
  year: { height: YEAR_HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, overflow: 'hidden' },
})
