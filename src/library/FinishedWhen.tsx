import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { NumberDialog } from '@/ui/NumberDialog'
import { spacing } from '@/ui/theme'
import { useNow } from '@/ui/useNow'

const FIRST_YEAR = 1900

type Props = {
  /** The year it was read, or null when nobody remembers. */
  onChoose: (year: number | null) => void
  onDismiss: () => void
}

/** Asks when a book was read, for the ones without an exact day. */
export function FinishedWhen({ onChoose, onDismiss }: Props) {
  const [writing, setWriting] = useState(false)
  const year = new Date(useNow()).getFullYear()

  if (writing) {
    return (
      <NumberDialog
        title="¿En qué año lo leíste?"
        initial={null}
        validate={(value) => (value < FIRST_YEAR || value > year ? `Escribe un año entre ${FIRST_YEAR} y ${year}.` : null)}
        onSubmit={onChoose}
        onDismiss={onDismiss}
      />
    )
  }
  return (
    <Dialog title="¿Cuándo lo leíste?" supporting="El día exacto lo puedes poner después, en Terminado." onDismiss={onDismiss}>
      {(leave) => (
        <>
          <View style={styles.options}>
            <Button label={`En ${year}, sin día exacto`} variant="tonal" onPress={() => leave(() => onChoose(year))} />
            <Button label={`El año pasado, en ${year - 1}`} variant="tonal" onPress={() => leave(() => onChoose(year - 1))} />
            <Button label="Otro año" variant="tonal" onPress={() => leave(() => setWriting(true))} />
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

const styles = StyleSheet.create({ options: { gap: spacing.sm } })
