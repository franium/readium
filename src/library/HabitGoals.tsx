import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { haptic } from '@/ui/haptics'
import { Icon, type IconName } from '@/ui/Icon'
import { NumberDialog } from '@/ui/NumberDialog'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { HABIT_LIMITS, habitProgress, HABITS, isHabitGoal, pagesToday, type Habit } from './habits'
import { useBooks, useHabits } from './LibraryProvider'

const ICON: Record<Habit, IconName> = { streak: 'local_fire_department', pages: 'auto_stories' }
const OFFER: Record<Habit, { title: string; detail: string }> = {
  streak: { title: 'Una racha de días', detail: 'Los días seguidos que quieres leer' },
  pages: { title: 'Páginas al día', detail: 'Las que quieres leer cada día' },
}
const ASK: Record<Habit, { title: string; supporting: string }> = {
  streak: { title: 'Tu meta de racha', supporting: '¿Cuántos días seguidos quieres leer?' },
  pages: { title: 'Tu meta de cada día', supporting: '¿Cuántas páginas quieres leer al día? Cuentan las que vas anotando.' },
}

type Props = {
  /** Days in a row up to today. */
  streak: number
  now: number
  /** Leaves out the ones not set, instead of offering them. */
  onlySet?: boolean
}

/** The goals of every day, with how far they are. Tapping one sets it, changes it or takes it away. */
export function HabitGoals({ streak, now, onlySet = false }: Props) {
  const theme = useTheme()
  const books = useBooks()
  const [habits, setHabit] = useHabits()
  const [editing, setEditing] = useState<Habit | null>(null)
  const pages = useMemo(() => pagesToday(books, now), [books, now])
  const shown = onlySet ? HABITS.filter((habit) => habits[habit] !== undefined) : HABITS
  if (shown.length === 0) return null
  return (
    <View>
      {shown.map((habit) => {
        const goal = habits[habit]
        const progress = goal === undefined ? null : habitProgress(habit, goal, habit === 'pages' ? pages : streak)
        const title = progress?.title ?? OFFER[habit].title
        const detail = progress?.state ?? OFFER[habit].detail
        const met = progress?.met ?? false
        return (
          <PressableScale
            key={habit}
            accessibilityRole="button"
            accessibilityLabel={`${title}. ${detail}`}
            accessibilityHint={progress ? 'Cambia la meta' : 'Pone una meta'}
            onPress={() => setEditing(habit)}
            pressedScale={0.98}
            rippleColor={theme.ripple}
            style={styles.row}
          >
            <View style={[styles.icon, { backgroundColor: met ? theme.primary : theme.primaryContainer }]}>
              <Icon name={met ? 'check' : ICON[habit]} size={22} color={met ? theme.onPrimary : theme.onPrimaryContainer} />
            </View>
            <View style={styles.text}>
              <Text variant="titleMedium">{title}</Text>
              <Text variant="bodyMedium" color={met ? theme.primary : theme.onSurfaceVariant}>
                {detail}
              </Text>
              {progress && !met ? <ProgressBar value={progress.value} label={detail} style={styles.bar} growIn /> : null}
            </View>
            {progress ? null : <Icon name="add" color={theme.primary} />}
          </PressableScale>
        )
      })}
      {editing ? <HabitDialog habit={editing} goal={habits[editing] ?? null} onSave={(goal) => setHabit(editing, goal)} onClose={() => setEditing(null)} /> : null}
    </View>
  )
}

function HabitDialog({ habit, goal, onSave, onClose }: { habit: Habit; goal: number | null; onSave: (goal: number | null) => void; onClose: () => void }) {
  const { min, max } = HABIT_LIMITS[habit]
  const save = (value: number | null) => {
    onSave(value)
    haptic.confirm()
    onClose()
  }
  return (
    <NumberDialog
      {...ASK[habit]}
      initial={goal}
      validate={(value) => (isHabitGoal(habit, value) ? null : `Elige entre ${min} y ${max} ${habit === 'streak' ? 'días' : 'páginas'}.`)}
      onSubmit={save}
      onDismiss={onClose}
      secondary={goal === null ? undefined : { label: 'Quitar meta', onPress: () => save(null) }}
    />
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, borderRadius: radius.md },
  icon: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  bar: { marginTop: spacing.sm },
})
