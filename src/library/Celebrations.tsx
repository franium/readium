import { useEffect, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { DialogFrame } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { CelebrationStage } from './CelebrationStage'
import { cheersFor, cheerWords, pagesByDay, type Cheer, type CheerWords } from './cheers'
import { useLibrary, useSettings } from './LibraryProvider'
import { dayKey } from './month'

/** The page and the day are saved one after the other, and the sheet they were written on leaves first. */
const SETTLE_MS = 700

type Shown = { cheer: Cheer; words: CheerWords }

/**
 * Watches what is read today and celebrates a day of many pages or a long streak, once a day at most.
 * Only something read today sets it off: opening the app or marking a day gone by does not.
 */
export function Celebrations() {
  const library = useLibrary()
  const settings = useSettings()
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    const read = () => {
      const day = dayKey(Date.now())
      return { day, marked: settings.readDays().includes(day), pages: pagesByDay(library.getSnapshot()).get(day) ?? 0 }
    }
    let before = read()
    let timer: ReturnType<typeof setTimeout> | undefined
    /** Marked on the widget with the app behind: it waits until the reader comes. */
    let waiting: string | null = null

    const celebrate = () => {
      const now = Date.now()
      const day = dayKey(now)
      if (AppState.currentState !== 'active') {
        waiting = day
        return
      }
      waiting = null
      if (!settings.cheers() || settings.cheeredOn() === day) return
      const [first, ...rest] = cheersFor(library.getSnapshot(), settings.readDays(), now, settings.habits().streak ?? null)
      if (!first) return
      settings.setCheeredOn(day)
      haptic.confirm()
      setShown({ cheer: first, words: cheerWords([first, ...rest], now) })
    }
    const check = () => {
      const after = read()
      const news = after.day === before.day ? (after.marked && !before.marked) || after.pages > before.pages : after.marked || after.pages > 0
      before = after
      if (!news) return
      clearTimeout(timer)
      timer = setTimeout(celebrate, SETTLE_MS)
    }

    const stopLibrary = library.subscribe(check)
    const stopSettings = settings.subscribe(check)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && waiting === dayKey(Date.now())) timer = setTimeout(celebrate, SETTLE_MS)
    })
    return () => {
      clearTimeout(timer)
      stopLibrary()
      stopSettings()
      subscription.remove()
    }
  }, [library, settings])

  return shown ? <CheerDialog {...shown} onClose={() => setShown(null)} /> : null
}

/** Terracotta for the streak, as everywhere; green for the pages. */
function CheerDialog({ cheer, words, onClose }: Shown & { onClose: () => void }) {
  const theme = useTheme()
  const streak = cheer.kind === 'milestone' || cheer.kind === 'streak-record' || cheer.kind === 'streak-goal'
  const [paper, ink, shape, onShape] = streak
    ? [theme.tertiaryContainer, theme.onTertiaryContainer, theme.accent, theme.tertiaryContainer]
    : [theme.primaryContainer, theme.onPrimaryContainer, theme.primary, theme.onPrimary]
  return (
    <DialogFrame color={paper} onDismiss={onClose}>
      {(leave) => (
        <View style={styles.content}>
          <CelebrationStage color={shape}>
            <View style={styles.figure}>
              <Icon name={streak ? 'local_fire_department' : 'auto_stories'} size={36} color={onShape} />
              <Text variant="displayMedium" color={onShape} allowFontScaling={false}>
                {cheer.count}
              </Text>
              <Text variant="titleMedium" color={onShape} allowFontScaling={false}>
                {streak ? 'días' : 'páginas'}
              </Text>
            </View>
          </CelebrationStage>
          <Text variant="headlineMedium" emphasized color={ink} accessibilityRole="header" style={styles.center}>
            {words.title}
          </Text>
          <Text variant="bodyLarge" color={ink} style={styles.center}>
            {words.body}
          </Text>
          {words.also ? (
            <Text variant="titleMedium" color={ink} style={styles.center}>
              {words.also}
            </Text>
          ) : null}
          <Button label="A por más" onPress={() => leave(onClose)} style={styles.done} />
        </View>
      )}
    </DialogFrame>
  )
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
  figure: { alignItems: 'center' },
  done: { alignSelf: 'stretch', marginTop: spacing.sm },
})
