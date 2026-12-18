import * as Notifications from 'expo-notifications'
// By name: the lint rule does not see this enum through the namespace.
import { AndroidImportance } from 'expo-notifications'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLibrary } from './LibraryProvider'
import { loanReminders } from './loans'

const CHANNEL = 'loans'
const PREFIX = `${CHANNEL}:`

/**
 * One notification for each loan, the morning it turns two months long. Only where notifications are
 * already allowed (for the reading reminder): lending a book never asks for them. Renders nothing.
 */
export function LoanReminders() {
  const library = useLibrary()

  useEffect(() => {
    let planned: string | null = null
    let work: Promise<void> = Promise.resolve()
    const sync = () => {
      const reminders = loanReminders(library.getSnapshot(), Date.now())
      const plan = reminders.map((r) => `${r.id}@${r.date}`).join()
      if (plan === planned) return
      planned = plan
      work = work
        .then(async () => {
          if (!(await Notifications.getPermissionsAsync()).granted) {
            planned = null
            return
          }
          await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Préstamos', importance: AndroidImportance.DEFAULT })
          for (const scheduled of await Notifications.getAllScheduledNotificationsAsync()) {
            if (scheduled.identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(scheduled.identifier)
          }
          for (const r of reminders) {
            await Notifications.scheduleNotificationAsync({
              identifier: `${PREFIX}${r.id}`,
              content: { title: `${r.title} sigue prestado`, body: `Se lo dejaste a ${r.name} hace dos meses. ¿Te lo devolvió?` },
              trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: CHANNEL },
            })
          }
        })
        .catch((error: unknown) => {
          console.warn('[loans] could not plan', error)
          planned = null
        })
    }
    sync()
    const unsubscribe = library.subscribe(sync)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => {
      unsubscribe()
      subscription.remove()
    }
  }, [library])

  return null
}
