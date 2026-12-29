import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { ChallengeRow } from '@/library/ChallengeRow'
import { challengeProgress, yearsWithRoom, type Challenge } from '@/library/challenges'
import { useBooks, useChallengeList, useReadDays } from '@/library/LibraryProvider'
import { dayKey, readingWeek } from '@/library/month'
import { ReadingCalendar } from '@/library/ReadingCalendar'
import { WeekStrip } from '@/library/WeekStrip'
import { longestRun } from '@/library/year'
import { yearDays } from '@/library/year-days'
import { YearDaysSection } from '@/library/YearDaysGrid'
import { Button } from '@/ui/Button'
import { Figure } from '@/ui/Figure'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { Section, sectionAction } from '@/ui/Section'
import { Text } from '@/ui/Text'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

/** How steadily the reader reads, and what they set out to read, this year and the ones before. */
export default function HabitsScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const now = useNow()
  const year = new Date(now).getFullYear()
  const [readDays, setDayRead] = useReadDays()
  const [calendar, setCalendar] = useState(false)
  const week = useMemo(() => readingWeek(readDays, now), [readDays, now])
  const longest = useMemo(() => longestRun(readDays), [readDays])
  const days = useMemo(() => yearDays(books, readDays, year, now), [books, readDays, year, now])
  const challenges = useChallengeList()
  const current = challenges.filter((challenge) => challenge.year >= year)
  const pastYears = [...new Set(challenges.filter((challenge) => challenge.year < year).map((challenge) => challenge.year))].reverse()
  const toggleDay = (date: number, read: boolean) => setDayRead(dayKey(date), read)

  const rows = (list: readonly Challenge[]) =>
    list.map((challenge) => (
      <ChallengeRow
        key={challenge.id}
        challenge={challenge}
        progress={challengeProgress(challenge, books)}
        upcoming={challenge.year > year}
        onPress={() => router.push({ pathname: '/challenge/[id]', params: { id: challenge.id } })}
      />
    ))

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Hábitos y retos" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={styles.content}>
        {/* Not highlighted: the circles of the days read are of that same colour. */}
        <Section title="Tu racha">
          <View style={styles.streak}>
            <View style={styles.figures}>
              <Figure centered value={String(week.streak)} label={week.streak === 1 ? 'día seguido' : 'días seguidos'} />
              <Figure centered value={String(longest)} label="tu mejor racha" accessibilityLabel={`Tu mejor racha, ${longest === 1 ? '1 día' : `${longest} días`}`} />
              <Figure centered value={String(days.read)} label={`${days.read === 1 ? 'día' : 'días'} en ${year}`} />
            </View>
            <WeekStrip days={week.days} onToggle={toggleDay} onOpenMonth={() => setCalendar(true)} />
          </View>
        </Section>

        <Section
          title="Tus retos"
          trailing={
            current.length > 0 && yearsWithRoom(challenges, now).length > 0 ? (
              <Button label="Añadir" variant="text" icon="add" accessibilityLabel="Ponerme otro reto" onPress={() => router.push('/new-challenge')} style={sectionAction} />
            ) : undefined
          }
        >
          {current.length > 0 ? (
            rows(current)
          ) : (
            <View style={styles.none}>
              <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
                Termina una serie, rescata libros olvidados o conoce autores nuevos. Readium lleva la cuenta.
              </Text>
              <Button label="Ponerme un reto" variant="tonal" icon="flag" onPress={() => router.push('/new-challenge')} style={styles.start} />
            </View>
          )}
        </Section>

        <YearDaysSection days={days} title={`Tu ${year}, día a día`} />

        {pastYears.map((past) => (
          <Section key={past} title={`Retos de ${past}`}>
            {rows(challenges.filter((challenge) => challenge.year === past))}
          </Section>
        ))}
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
      {calendar ? <ReadingCalendar readDays={readDays} now={now} onToggle={toggleDay} onDismiss={() => setCalendar(false)} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.lg, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl },
  streak: { gap: spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.sm },
  none: { gap: spacing.md },
  start: { alignSelf: 'flex-start' },
})
