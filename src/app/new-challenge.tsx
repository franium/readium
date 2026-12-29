import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { CHALLENGE_ICON } from '@/library/ChallengeRow'
import { CHALLENGE_RULE, challengeIdeas, CHALLENGES_MAX, challengeTitle, yearsWithRoom, type ChallengeDraft } from '@/library/challenges'
import { ChallengeSheet } from '@/library/ChallengeSheet'
import { useBooks, useChallengeList, useChallenges } from '@/library/LibraryProvider'
import { Icon } from '@/ui/Icon'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

/** Challenges this library can take on; choosing one opens it to adjust. */
export default function NewChallengeScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const challenges = useChallenges()
  const list = useChallengeList()
  const now = useNow()
  const showSnackbar = useSnackbar()
  const [chosen, setChosen] = useState<ChallengeDraft | null>(null)
  const year = new Date(now).getFullYear()
  const years = yearsWithRoom(list, now)
  const ideas = useMemo(() => challengeIdeas(books, now), [books, now])
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Nuevo reto" onBack={goBack} scrollY={scrollY} />
      <Animated.ScrollView showsVerticalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={16} style={styles.flex} contentContainerStyle={styles.content}>
        <Text variant="bodyLarge" color={theme.onSurfaceVariant}>
          {years.length > 0
            ? 'Elige uno y ajústalo a tu gusto. Readium lleva la cuenta con los libros que vas terminando.'
            : `Ya tienes ${CHALLENGES_MAX} retos. Quita uno para ponerte otro: con más, leer se parecería a una lista de tareas.`}
        </Text>
        {years.length > 0
          ? ideas.map((idea) => (
              <PressableScale
                key={idea.kind}
                accessibilityRole="button"
                accessibilityLabel={`${challengeTitle(idea)}. ${CHALLENGE_RULE[idea.kind]}`}
                haptic
                pressedScale={0.98}
                rippleColor={theme.ripple}
                onPress={() => setChosen(idea)}
                style={[styles.idea, { backgroundColor: theme.surfaceContainerLow }]}
              >
                <View style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
                  <Icon name={CHALLENGE_ICON[idea.kind]} color={theme.onPrimaryContainer} />
                </View>
                <View style={styles.flex}>
                  <Text variant="titleMedium">{challengeTitle(idea)}</Text>
                  <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
                    {CHALLENGE_RULE[idea.kind]}
                  </Text>
                </View>
              </PressableScale>
            ))
          : null}
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
      {chosen ? (
        <ChallengeSheet
          initial={chosen}
          years={years}
          submitLabel="Aceptar el reto"
          onDismiss={() => setChosen(null)}
          onSubmit={(draft, forYear) => {
            const { id } = challenges.add(draft, forYear)
            setChosen(null)
            goBack()
            showSnackbar(forYear > year ? `Reto listo para ${forYear}` : 'Reto aceptado', { label: 'Deshacer', onPress: () => challenges.remove(id) })
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  idea: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, borderRadius: radius.card, padding: spacing.lg, overflow: 'hidden' },
  icon: { width: 48, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
})
