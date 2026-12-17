import { dayKey } from './month.ts'

/** When the reader wants the reminder ("21:30"); nothing stored means it is off. */
export const REMINDER_KEY = 'reminder:time'

/** How far ahead it is planned: if Readium is not opened in this long, it stops insisting. */
export const REMINDER_DAYS = 14

export type ReminderTime = { hour: number; minute: number }

export function parseReminderTime(text: string | null): ReminderTime | null {
  const match = text?.match(/^([01]\d|2[0-3]):([0-5]\d)$/)
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null
}

export const formatReminderTime = ({ hour, minute }: ReminderTime) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

/** The moments to remind at, from now on: one a day, leaving out today once it is marked as read. */
export function reminderDates({ hour, minute }: ReminderTime, readDays: readonly string[], now: number): number[] {
  const today = new Date(now)
  const read = new Set(readDays)
  return Array.from({ length: REMINDER_DAYS }, (_, offset) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, hour, minute).getTime(),
  ).filter((date) => date > now && !read.has(dayKey(date)))
}
