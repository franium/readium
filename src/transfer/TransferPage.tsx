import { useRouter } from 'expo-router'
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { StyleSheet, View, type ScrollViewInstance } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Appear } from '@/ui/Appear'
import { haptic } from '@/ui/haptics'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { enterUp } from '@/ui/motion'
import { TimeoutError } from '@/search/timeout'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { BackupError } from './backup'
import { DriveError } from './drive'
import { GoodreadsImportError } from './goodreads'
import { DriveNotConnectedError } from './google-drive-auth'

/** Runs the page's tasks one at a time: which one is busy, and the message the last one left. */
export function useTransferTask<Kind extends string>() {
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState<Kind | null>(null)
  const [report, setReport] = useState<string | null>(null)
  const scroll = useRef<ScrollViewInstance>(null)

  const run = async (kind: Kind, task: () => Promise<string | null>) => {
    setBusy(kind)
    try {
      const message = await task()
      if (message) {
        haptic.confirm()
        setReport(message)
        // The report opens at the top: some buttons sit further down.
        scroll.current?.scrollTo({ y: 0, animated: true })
      }
    } catch (error) {
      if (__DEV__) console.warn(`Transfer (${kind}) failed:`, error)
      showSnackbar(
        error instanceof GoodreadsImportError
          ? 'Ese archivo no es una exportación de Goodreads.'
          : error instanceof BackupError
            ? 'Ese archivo no es una copia de Readium válida. No se cambió nada.'
            : error instanceof DriveNotConnectedError
              ? 'Google Drive se desconectó. Vuelve a conectarlo.'
              : error instanceof DriveError || error instanceof TimeoutError
                ? 'Google Drive no respondió. Inténtalo de nuevo en un rato.'
                : `No se pudo completar. Inténtalo de nuevo.${errorCode(error)}`,
      )
    } finally {
      setBusy(null)
    }
  }
  return { busy, report, run, scroll }
}

type PageProps = { title: string; report: string | null; scroll: RefObject<ScrollViewInstance | null>; children: ReactNode }

/** A settings page opened from Perfil: its cards read as one group, joined by a hairline gap. */
export function TransferPage({ title, report, scroll, children }: PageProps) {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title={title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
      >
        {report ? (
          <Appear entering={enterUp()} style={[styles.report, { backgroundColor: theme.primaryContainer }]}>
            <Text variant="bodyLarge" color={theme.onPrimaryContainer} accessibilityLiveRegion="polite">
              {report}
            </Text>
          </Appear>
        ) : null}
        <View style={styles.group}>{children}</View>
      </Animated.ScrollView>
    </View>
  )
}

/** One card of a page. Without a title, the page's own already says it. */
export function Section({ title, body, busy, children }: { title?: string; body: string; busy: boolean; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={[cardStyles.section, { backgroundColor: theme.surfaceContainerLow }]}>
      {title ? <Text variant="titleMedium">{title}</Text> : null}
      <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
        {body}
      </Text>
      <View style={cardStyles.action}>{busy ? <LoadingIndicator size={40} label="Procesando" /> : children}</View>
    </View>
  )
}

/** Buttons inside a card. */
export const cardStyles = StyleSheet.create({
  flex: { flex: 1 },
  section: { borderRadius: radius.xs, padding: spacing.lg, gap: spacing.sm },
  action: { marginTop: spacing.sm, minHeight: 56, justifyContent: 'center', alignItems: 'stretch' },
  // Side by side while both labels fit on one line; otherwise one below the other.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  button: { flexGrow: 1, paddingHorizontal: spacing.lg },
  stack: { gap: spacing.xs },
  // Text buttons line their label up with the card's text.
  alignStart: { alignSelf: 'flex-start', marginLeft: -spacing.md },
})

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.xl },
  report: { borderRadius: radius.card, padding: spacing.lg },
  group: { gap: 2, borderRadius: radius.card, overflow: 'hidden' },
})

/** Google sign-in fails with a bare code ("10" = DEVELOPER_ERROR: no OAuth client for this SHA-1); show it. */
function errorCode(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : ''
  return code ? ` (código ${code})` : ''
}
