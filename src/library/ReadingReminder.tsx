import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useSettings } from './LibraryProvider'
import { cancelLoanNotices, planReminders } from './reading-notifications'
import { parseReminderTime, REMINDER_KEY, reminderDates } from './reminder'

/**
 * Keeps the notifications in step with the chosen hour and the days already read, and plans the
 * next ones each time the app is opened. Renders nothing.
 */
export function ReadingReminder() {
  const settings = useSettings()

  useEffect(() => {
    cancelLoanNotices().catch((error: unknown) => console.warn('[loans] could not cancel', error))
  }, [])

  useEffect(() => {
    // Nothing is touched on a phone that never turned it on.
    let planned = parseReminderTime(settings.text(REMINDER_KEY)) ? null : ''
    let work: Promise<void> = Promise.resolve()
    const sync = () => {
      const time = parseReminderTime(settings.text(REMINDER_KEY))
      const dates = time ? reminderDates(time, settings.readDays(), Date.now()) : []
      const plan = dates.join()
      if (plan === planned) return
      planned = plan
      work = work
        .then(() => planReminders(dates))
        .catch((error: unknown) => {
          console.warn('[reminder] could not plan', error)
          // Tried again the next time something changes or the app is opened.
          planned = null
        })
    }
    sync()
    const unsubscribe = settings.subscribe(sync)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => {
      unsubscribe()
      subscription.remove()
    }
  }, [settings])

  return null
}
