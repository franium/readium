import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLibrary, useSettings } from '@/library/LibraryProvider'
import { readingWidget } from './ReadingWidget'
import { widgetCover } from './widget-cover'
import { widgetBook, widgetData } from './widget-data'
import { widgetTint } from './widget-tint'

/** Several changes usually come together, such as a page and the day it was read. */
const SETTLE_MS = 400

/** Keeps the home screen widget in step with the library and the days read. Renders nothing. */
export function HomeWidget() {
  const library = useLibrary()
  const settings = useSettings()

  useEffect(() => {
    let shown = ''
    let turn = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const update = async () => {
      turn += 1
      const mine = turn
      const now = Date.now()
      const books = library.getSnapshot()
      const base = widgetData(books, settings.readDays(), now, settings.goal(new Date(now).getFullYear()))
      const cover = await widgetCover(widgetBook(books, now))
      const data = { ...base, cover, tint: settings.widgetTint() ? await widgetTint(cover) : '' }
      const next = JSON.stringify(data)
      // A later change may have overtaken a cover still on its way.
      if (mine !== turn || next === shown) return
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
      subscription.remove()
    }
  }, [library, settings])

  return null
}
