import { useLocalSearchParams, useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { SHELF_LABEL, type Book } from '@/library/book'
import { BookRow } from '@/library/BookRow'
import { CHALLENGE_RULE, challengeCandidates, challengeProgress, challengeTitle, progressText } from '@/library/challenges'
import { ChallengeSheet } from '@/library/ChallengeSheet'
import { useBooks, useChallengeList, useChallenges } from '@/library/LibraryProvider'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { haptic } from '@/ui/haptics'
import { IconButton } from '@/ui/IconButton'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { ProgressBar } from '@/ui/ProgressBar'
import { Section } from '@/ui/Section'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

/** Enough to choose from; the rest are on Por leer. */
const CANDIDATES = 10

/** A challenge, the books that count for it and those waiting that would. */
export default function ChallengeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const challenges = useChallenges()
  const challenge = useChallengeList().find((c) => c.id === id)
  const showSnackbar = useSnackbar()
  const now = useNow()
  const [editing, setEditing] = useState(false)
  const progress = useMemo(() => (challenge ? challengeProgress(challenge, books) : null), [challenge, books])
  const candidates = useMemo(() => (challenge ? challengeCandidates(challenge, books, now).slice(0, CANDIDATES) : []), [challenge, books, now])
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))

  if (!challenge || !progress) {
    return (
      <View style={[styles.flex, { backgroundColor: theme.surface }]}>
        <TopBar title="Reto" onBack={goBack} scrollY={scrollY} />
        <View style={styles.flex}>
          <EmptyState icon="flag" title="Este reto ya no está" />
        </View>
        <PageNavigationBar active="index" />
      </View>
    )
  }

  const year = new Date(now).getFullYear()
  const over = challenge.year < year
  const remove = () => {
    haptic.confirm()
    challenges.remove(challenge.id)
    goBack()
    showSnackbar('Reto quitado', { label: 'Deshacer', onPress: () => challenges.restore(challenge) })
  }
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title={`Reto de ${challenge.year}`}
        onBack={goBack}
        scrollY={scrollY}
        trailing={over ? undefined : <IconButton icon="edit" accessibilityLabel="Cambiar el reto" onPress={() => setEditing(true)} />}
      />
      <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={styles.content}>
        <Section highlighted title={challengeTitle(challenge)}>
          <View style={styles.summary}>
            <Text variant="figure" color={theme.onPrimaryContainer}>
              {progress.finished ? `Cumplido, ${progressText(challenge, progress)}` : progressText(challenge, progress)}
            </Text>
            <ProgressBar value={progress.target > 0 ? Math.min(1, progress.done / progress.target) : 0} label={progressText(challenge, progress)} trackColor={theme.inset} height={12} growIn />
            <Text variant="bodyMedium" color={theme.onPrimaryContainer}>
              {challenge.year > year ? `Empieza el 1 de enero de ${challenge.year}. ` : null}
              {CHALLENGE_RULE[challenge.kind]}
            </Text>
          </View>
        </Section>
        <Books title={challenge.kind === 'series' ? 'Leídos' : 'Han contado'} books={progress.counted} />
        {progress.finished || over ? null : <Books title={challenge.kind === 'series' ? 'Te quedan' : 'Encajan en este reto'} books={candidates} shelf />}
        <Button label="Quitar el reto" variant="text" icon="delete" onPress={remove} style={styles.remove} />
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
      {editing ? (
        <ChallengeSheet
          initial={challenge}
          years={[challenge.year]}
          submitLabel="Guardar"
          onDismiss={() => setEditing(false)}
          onSubmit={(draft) => {
            challenges.change(challenge.id, draft)
            setEditing(false)
          }}
        />
      ) : null}
    </View>
  )
}

function Books({ title, books, shelf = false }: { title: string; books: readonly Book[]; shelf?: boolean }) {
  const theme = useTheme()
  if (books.length === 0) return null
  return (
    <View style={styles.books}>
      <Text variant="titleLarge" accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.rows}>
        {books.map((book) => (
          <BookRow
            key={book.id}
            book={book}
            metaLabel={shelf ? SHELF_LABEL[book.shelf] : undefined}
            meta={
              shelf && book.shelf === 'reading' ? (
                <Text variant="labelMedium" color={theme.primary}>
                  {SHELF_LABEL.reading}
                </Text>
              ) : null
            }
          />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.xl, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  summary: { gap: spacing.md },
  books: { gap: spacing.sm },
  // The rows bring their own side padding.
  rows: { marginHorizontal: -spacing.gutter },
  remove: { alignSelf: 'center' },
})
