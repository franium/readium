import { StyleSheet, View } from 'react-native'
import { Icon, type IconName } from '@/ui/Icon'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { challengeTitle, progressText, type Challenge, type ChallengeKind, type ChallengeProgress } from './challenges'

export const CHALLENGE_ICON: Record<ChallengeKind, IconName> = {
  series: 'collections_bookmark',
  dusty: 'schedule',
  authors: 'person',
  topic: 'category',
  long: 'menu_book',
}

type Props = {
  challenge: Challenge
  progress: ChallengeProgress
  /** Its year has not begun. */
  upcoming?: boolean
  onPress?: () => void
}

/** A challenge in a line, with how far it is. */
export function ChallengeRow({ challenge, progress, upcoming = false, onPress }: Props) {
  const theme = useTheme()
  const title = challengeTitle(challenge)
  const state = upcoming ? 'Empieza el 1 de enero' : progress.finished ? 'Reto cumplido' : progressText(challenge, progress)
  const finished = progress.finished && !upcoming
  return (
    <PressableScale
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${title}. ${state}`}
      disabled={!onPress}
      onPress={onPress}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={styles.row}
    >
      <View style={[styles.icon, { backgroundColor: finished ? theme.primary : theme.primaryContainer }]}>
        <Icon name={finished ? 'check' : CHALLENGE_ICON[challenge.kind]} size={22} color={finished ? theme.onPrimary : theme.onPrimaryContainer} />
      </View>
      <View style={styles.text}>
        <Text variant="titleMedium">{title}</Text>
        <Text variant="bodyMedium" color={finished ? theme.primary : theme.onSurfaceVariant}>
          {state}
        </Text>
        {upcoming || finished ? null : <ProgressBar value={progress.target > 0 ? Math.min(1, progress.done / progress.target) : 0} label={state} style={styles.bar} growIn />}
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64, paddingVertical: spacing.sm, borderRadius: radius.md },
  icon: { width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  bar: { marginTop: spacing.sm },
})
