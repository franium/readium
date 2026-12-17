import { haptic } from '@/ui/haptics'
import { NumberDialog } from '@/ui/NumberDialog'
import { GOAL_MAX, isValidGoal } from './book'
import { useGoal } from './LibraryProvider'

/** Sets, changes or removes the reading goal of a year. */
export function GoalDialog({ year, onClose }: { year: number; onClose: () => void }) {
  const [goal, setGoal] = useGoal(year)
  return (
    <NumberDialog
      title={`Tu meta para ${year}`}
      supporting="¿Cuántos libros quieres leer este año?"
      initial={goal}
      validate={(value) => (isValidGoal(value) ? null : `Elige entre 1 y ${GOAL_MAX} libros.`)}
      onSubmit={(value) => {
        setGoal(value)
        haptic.confirm()
        onClose()
      }}
      onDismiss={onClose}
      secondary={
        goal !== null
          ? {
              label: 'Quitar meta',
              onPress: () => {
                setGoal(null)
                onClose()
              },
            }
          : undefined
      }
    />
  )
}
