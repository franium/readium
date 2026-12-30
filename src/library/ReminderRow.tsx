import { useState, useSyncExternalStore } from 'react'
import { Linking, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Dialog, dialogActions } from '@/ui/Dialog'
import { SettingRow } from '@/ui/SettingRow'
import { useSnackbar } from '@/ui/Snackbar'
import { useSettings } from './LibraryProvider'
import { pickReminderTime, requestReminderPermission } from './reading-notifications'
import { formatReminderTime, parseReminderTime, REMINDER_KEY } from './reminder'

/** The daily reminder: off until the reader picks an hour. */
export function ReminderRow() {
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const showSnackbar = useSnackbar()
  const [asking, setAsking] = useState(false)
  const time = parseReminderTime(settings.text(REMINDER_KEY))

  const choose = async () => {
    const picked = await pickReminderTime(time)
    if (!picked) return
    if (!(await requestReminderPermission())) {
      showSnackbar('Readium no tiene permiso para avisarte.', {
        label: 'Abrir ajustes',
        onPress: () => {
          Linking.openSettings().catch(() => {})
        },
      })
      return
    }
    settings.setText(REMINDER_KEY, formatReminderTime(picked))
  }

  return (
    <>
      <SettingRow
        icon="notifications"
        label="Recordatorio"
        detail={time ? `Sobre las ${formatReminderTime(time)}, si ese día no has leído` : 'Un aviso al día para leer un rato'}
        tone={time ? 'active' : undefined}
        onPress={() => (time ? setAsking(true) : void choose())}
      />
      {asking ? (
        <Dialog
          title="Recordatorio"
          supporting="Solo avisa los días que aún no has marcado como leídos."
          onDismiss={() => setAsking(false)}
        >
          {(leave) => (
            <View style={dialogActions}>
              <Button
                label="Quitar"
                variant="text"
                onPress={() =>
                  leave(() => {
                    setAsking(false)
                    settings.clear(REMINDER_KEY)
                  })
                }
              />
              <Button
                label="Cambiar la hora"
                variant="text"
                onPress={() =>
                  leave(() => {
                    setAsking(false)
                    void choose()
                  })
                }
              />
            </View>
          )}
        </Dialog>
      ) : null}
    </>
  )
}
