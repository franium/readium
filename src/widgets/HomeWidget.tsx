import { useEffect } from 'react'
import { AppState } from 'react-native'
import { addUserInteractionListener } from 'expo-widgets'
import { useLibrary, useSettings } from '@/library/LibraryProvider'
import { readingWidget } from './ReadingWidget'
import { widgetCover } from './widget-cover'
import { widgetBook, widgetData, widgetMarks } from './widget-data'
import { widgetTint } from './widget-tint'

/** Several changes usually come together, such as a page and the day it was read. */
const SETTLE_MS = 400

/** Keeps the home screen widget in step with the library and the days read, and takes the days marked on it. Renders nothing. */
export function HomeWidget() {
  const library = useLibrary()
  const settings = useSettings()

  useEffect(() => {
    let shown = ''
    let turn = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    /** The widget marks days on its own, often with Readium closed: they wait there until they are taken here. */
    const takeMarks = () => {
      try {
        const marks = widgetMarks(readingWidget.snapshot()?.marks)
        if (marks.length === 0) return
        // What is on the widget is no longer what was sent: the next update has to go out, and clears them.
        shown = ''
        for (const [day, read] of marks) if (settings.readDays().includes(day) !== read) settings.setDayRead(day, read)
      } catch (error) {
        console.warn('[widget] could not read its marks', error)
      }
    }
    const update = async () => {
      takeMarks()
      turn += 1
      const mine = turn
      const now = Date.now()
      const books = library.getSnapshot()
      const base = widgetData(books, settings.readDays(), now, settings.goal(new Date(now).getFullYear()))
      const cover = await widgetCover(widgetBook(books, now))
      const data = { ...base, cover, tint: settings.widgetTint() ? await widgetTint(cover) : '' }
      const next = JSON.stringify(data)
      // A later change may have overtaken a cover still on its way.
      if (mine !== turn) return
      // Pressed while the cover was on its way: start again, with that day in.
      if (widgetMarks(readingWidget.snapshot()?.marks).some(([day, read]) => settings.readDays().includes(day) !== read)) return void update()
      if (next === shown) return
      try {
        readingWidget.updateSnapshot(data)
        shown = next
      } catch (error) {
        console.warn('[widget] could not update', error)
      }
    }
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(() => void update(), SETTLE_MS)
    }
    schedule()
    const stopLibrary = library.subscribe(schedule)
    const stopSettings = settings.subscribe(schedule)
    const pressed = addUserInteractionListener(() => void update())
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') schedule()
      if (state !== 'background') return
      // Timers may not run once in the background.
      clearTimeout(timer)
      void update()
    })
    return () => {
      turn += 1
      clearTimeout(timer)
      stopLibrary()
      stopSettings()
      pressed.remove()
      subscription.remove()
    }
  }, [library, settings])

  return null
}
