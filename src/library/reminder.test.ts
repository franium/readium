import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatReminderTime, parseReminderTime, REMINDER_DAYS, reminderDates } from './reminder.ts'

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime()

describe('reminder', () => {
  it('keeps the time as text and refuses anything else', () => {
    assert.deepEqual(parseReminderTime('09:05'), { hour: 9, minute: 5 })
    assert.equal(formatReminderTime({ hour: 9, minute: 5 }), '09:05')
    for (const text of [null, '', '24:00', '9:05', '12:60']) assert.equal(parseReminderTime(text), null)
  })
  it('starts today while the hour is to come', () => {
    const dates = reminderDates({ hour: 21, minute: 30 }, [], at(17, 19))
    assert.equal(dates.length, REMINDER_DAYS)
    assert.deepEqual(dates.slice(0, 2), [at(17, 21, 30), at(18, 21, 30)])
  })
  it('leaves today out once it is read, or once the hour has passed', () => {
    assert.equal(reminderDates({ hour: 21, minute: 30 }, ['2026-12-17'], at(17, 19))[0], at(18, 21, 30))
    assert.equal(reminderDates({ hour: 21, minute: 30 }, [], at(17, 22))[0], at(18, 21, 30))
  })
  it('keeps the hour when the clocks change', () => {
    const dates = reminderDates({ hour: 21, minute: 30 }, [], new Date(2026, 9, 20, 12).getTime())
    assert.ok(dates.every((date) => new Date(date).getHours() === 21))
  })
})
