import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import * as Notifications from 'expo-notifications'
// By name: the lint rule does not see this enum through the namespace.
import { AndroidImportance } from 'expo-notifications'
import { REMINDER_DAYS, type ReminderTime } from './reminder'

const CHANNEL = 'reading-reminder'
const identifier = (index: number) => `${CHANNEL}:${index}`

/** Android 13+ only asks once a channel exists. */
export async function requestReminderPermission(): Promise<boolean> {
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Recordatorio de lectura',
      importance: AndroidImportance.DEFAULT,
    })
    return (await Notifications.requestPermissionsAsync()).granted
  } catch (error) {
    console.warn('[reminder] permission failed', error)
    return false
  }
}

/** Replaces whatever was planned with a notification at each of these moments. */
export async function planReminders(dates: readonly number[]): Promise<void> {
  for (let index = 0; index < REMINDER_DAYS; index += 1) {
    await Notifications.cancelScheduledNotificationAsync(identifier(index))
  }
  for (const [index, date] of dates.entries()) {
    await Notifications.scheduleNotificationAsync({
      identifier: identifier(index),
      content: { title: '¿Has leído hoy?', body: 'Unas páginas bastan. Tu lectura te espera.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    })
  }
}

/** Older versions planned a notice for each book lent, up to two months ahead: without this they would still arrive. */
export async function cancelLoanNotices(): Promise<void> {
  for (const { identifier: id } of await Notifications.getAllScheduledNotificationsAsync()) {
    if (id.startsWith('loans:')) await Notifications.cancelScheduledNotificationAsync(id)
  }
  await Notifications.deleteNotificationChannelAsync('loans')
}

const DEFAULT_TIME: ReminderTime = { hour: 21, minute: 30 }

/** Opens the native time dialog; null when dismissed. */
export function pickReminderTime(current: ReminderTime | null): Promise<ReminderTime | null> {
  const { hour, minute } = current ?? DEFAULT_TIME
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      mode: 'time',
      design: 'material',
      is24Hour: true,
      title: '¿A qué hora te aviso?',
      value: new Date(2026, 0, 1, hour, minute),
      onChange: (event, date) =>
        resolve(event.type === 'set' && date ? { hour: date.getHours(), minute: date.getMinutes() } : null),
    })
  })
}
