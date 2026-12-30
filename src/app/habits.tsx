import { useRouter } from 'expo-router'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { HabitGoals } from '@/library/HabitGoals'
import { useBooks, useReadDays, useSettings } from '@/library/LibraryProvider'
import { dayKey, readingWeek } from '@/library/month'
import { ReadingCalendar } from '@/library/ReadingCalendar'
import { ReminderRow } from '@/library/ReminderRow'
import { WeekStrip } from '@/library/WeekStrip'
import { longestRun } from '@/library/year'
import { yearDays } from '@/library/year-days'
import { YearDaysSection } from '@/library/YearDaysGrid'
import { Figure } from '@/ui/Figure'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { Section } from '@/ui/Section'
import { SettingRow } from '@/ui/SettingRow'
import { spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

/** How steadily the reader reads, and what they set out to read every day. */
export default function HabitsScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const now = useNow()
  const year = new Date(now).getFullYear()
  const [readDays, setDayRead] = useReadDays()
  const [calendar, setCalendar] = useState(false)
  const week = useMemo(() => readingWeek(readDays, now), [readDays, now])
  const longest = useMemo(() => longestRun(readDays), [readDays])
  const days = useMemo(() => yearDays(books, readDays, year, now), [books, readDays, year, now])
  const toggleDay = (date: number, read: boolean) => setDayRead(dayKey(date), read)

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Hábitos" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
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

        <Section title="Tus metas">
          <HabitGoals streak={week.streak} now={now} />
        </Section>

        <YearDaysSection days={days} title={`Tu ${year}, día a día`} />

        <Section title="Tus avisos">
          <View style={styles.rows}>
            <ReminderRow />
            <SettingRow
              icon="local_fire_department"
              label="Celebraciones"
              detail="Tus rachas y tus días de muchas páginas"
              checked={settings.cheers()}
              onPress={() => settings.setCheers(!settings.cheers())}
              last
            />
          </View>
        </Section>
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
  // The rows bring their own padding, so they reach the card's edges.
  rows: { marginHorizontal: -spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.sm },
})
