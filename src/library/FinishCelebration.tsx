import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { DialogFrame } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { RatingInput } from '@/ui/RatingInput'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { largeCoverUrl, type Book } from './book'
import { CelebrationStage } from './CelebrationStage'
import { challengeNews } from './challenges'
import { finishLine } from './finish'
import { useBooks, useChallengeList, useLibrary, useSettings } from './LibraryProvider'
import { dayKey } from './month'
import { activeSession, FORGOTTEN_MINUTES, minutesOf, SESSION_KEY } from './session'

const FinishContext = createContext<(id: string) => void>(() => {})

/** Moves a book being read to Leídos, finished today, and celebrates it. */
export function useFinishBook(): (id: string) => void {
  return useContext(FinishContext)
}

/** Holds the celebration above every screen: the card that started it leaves with the book. */
export function FinishProvider({ children }: { children: ReactNode }) {
  const library = useLibrary()
  const settings = useSettings()
  const [before, setBefore] = useState<Book | null>(null)
  /** The day this marked as read, for undo; null when it already was. */
  const [marked, setMarked] = useState<string | null>(null)
  /** The sitting it ended, for undo. */
  const [ended, setEnded] = useState<string | null>(null)
  /** The day of the celebration before this one, for undo. */
  const [cheered, setCheered] = useState<string | null>(null)
  const finish = useCallback(
    (id: string) => {
      haptic.confirm()
      const previous = library.get(id)
      if (!previous || previous.shelf === 'read') return
      const clock = settings.text(SESSION_KEY)
      const session = activeSession(clock, library.get)
      const timed = session?.bookId === id ? session : null
      if (timed) {
        const minutes = Math.max(1, minutesOf(timed, Date.now()))
        // A clock left running says nothing of how long the end took.
        if (previous.pageCount && minutes <= FORGOTTEN_MINUTES) library.recordSession(id, timed, previous.pageCount, minutes)
        settings.clear(SESSION_KEY)
      }
      setEnded(timed ? clock : null)
      library.move(id, 'read')
      setBefore(previous)
      const today = dayKey(Date.now())
      const already = settings.readDays().includes(today)
      if (!already) settings.setDayRead(today, true)
      setMarked(already ? null : today)
      // One celebration is enough for a day, and this one wins.
      setCheered(settings.cheeredOn())
      settings.setCheeredOn(today)
    },
    [library, settings],
  )
  return (
    <FinishContext.Provider value={finish}>
      {children}
      {before ? (
        <Celebration
          before={before}
          onClose={() => setBefore(null)}
          onUndo={() => {
            library.restore(before)
            if (marked) settings.setDayRead(marked, false)
            settings.setCheeredOn(cheered)
            if (ended) settings.setText(SESSION_KEY, ended)
            setBefore(null)
          }}
        />
      ) : null}
    </FinishContext.Provider>
  )
}

function Celebration({ before, onClose, onUndo }: { before: Book; onClose: () => void; onUndo: () => void }) {
  const theme = useTheme()
  const library = useLibrary()
  const books = useBooks()
  const challenges = useChallengeList()
  const { id } = before
  const book = books.find((b) => b.id === id)
  if (!book) return null
  const ink = theme.onTertiaryContainer
  const news = challengeNews(challenges, books.map((b) => (b.id === id ? before : b)), books)
  return (
    <DialogFrame color={theme.tertiaryContainer} onDismiss={onClose}>
      {(leave) => (
        <View style={styles.content}>
          <CelebrationStage color={theme.accent}>
            <View style={styles.cover}>
              <Cover uri={largeCoverUrl(book.coverUrl)} title={book.title} width={COVER_WIDTH} />
            </View>
          </CelebrationStage>
          <Text variant="headlineMedium" emphasized color={ink} accessibilityRole="header" style={styles.center}>
            ¡Libro terminado!
          </Text>
          <Text variant="bodyLarge" color={ink} style={styles.center}>
            {finishLine(book, books)}
          </Text>
          {news ? (
            <Text variant="titleMedium" color={ink} style={styles.center}>
              {news}
            </Text>
          ) : null}
          <View style={styles.rating}>
            <Text variant="labelLarge" color={ink}>
              ¿Qué te pareció?
            </Text>
            <RatingInput
              value={book.rating}
              onChange={(rating) => library.rate(id, rating)}
              color={ink}
              hintColor={ink}
            />
          </View>
          <View style={styles.actions}>
            <Button label="Deshacer" variant="text" onPress={() => leave(onUndo)} />
            <Button label="Listo" onPress={() => leave(onClose)} style={styles.done} />
          </View>
        </View>
      )}
    </DialogFrame>
  )
}

const COVER_WIDTH = 104

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: spacing.md },
  center: { textAlign: 'center' },
  cover: { boxShadow: '0px 8px 20px rgba(41, 43, 39, 0.32)', borderRadius: radius.sm },
  rating: { alignItems: 'center', paddingTop: spacing.xs },
  actions: { flexDirection: 'row', alignSelf: 'stretch', gap: spacing.sm },
  done: { flex: 1 },
})
