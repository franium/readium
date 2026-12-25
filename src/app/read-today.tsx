import { Redirect } from 'expo-router'
import { useEffect } from 'react'
import { useSettings } from '@/library/LibraryProvider'
import { dayKey } from '@/library/month'
import { useSnackbar } from '@/ui/Snackbar'

/** readium://read-today, the button of the widget before it marked days on its own: marks the day and shows it on Inicio. It never takes the mark back. */
export default function ReadTodayScreen() {
  const settings = useSettings()
  const showSnackbar = useSnackbar()
  useEffect(() => {
    const today = dayKey(Date.now())
    if (settings.readDays().includes(today)) return showSnackbar('La lectura de hoy ya estaba registrada')
    settings.setDayRead(today, true)
    showSnackbar('Lectura de hoy registrada', { label: 'Deshacer', onPress: () => settings.setDayRead(today, false) })
  }, [settings, showSnackbar])
  return <Redirect href="/" />
}
