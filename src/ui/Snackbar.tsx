import { useSegments } from 'expo-router'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { enterUp, fadeOut } from './motion'
import { PressableScale } from './PressableScale'
import { Text } from './Text'
import { radius, spacing, useTheme } from './theme'

type Message = { id: number; text: string; actionLabel?: string; onAction?: () => void }
type Show = (text: string, action?: { label: string; onPress: () => void }) => void

const SnackbarContext = createContext<Show>(() => {})

export function useSnackbar(): Show {
  return useContext(SnackbarContext)
}

const DURATION_MS = 4000
/** Undo needs time to read the message, decide and reach the button. */
const ACTION_DURATION_MS = 10000
const BOTTOM_GAP = spacing.lg
/** Clears an 80dp bottom bar: the tabs (also on the pages of a book, a series or a collection), the scanner's hint or the confirm button of a selection. */
const RAISED_BOTTOM_GAP = 80 + spacing.sm
const RAISED_ROUTES = ['(tabs)', 'book', 'scan', 'mark-read', 'series', 'collection', 'collections', 'quotes', 'what-next']

/** M3 snackbar: inverse surface, one optional action, auto-dismiss. */
export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null)
  const nextId = useRef(0)

  const show = useCallback<Show>((text, action) => {
    nextId.current += 1
    setMessage({ id: nextId.current, text, actionLabel: action?.label, onAction: action?.onPress })
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), message.onAction ? ACTION_DURATION_MS : DURATION_MS)
    return () => clearTimeout(timer)
  }, [message])

  const value = useMemo(() => show, [show])

  return (
    <SnackbarContext.Provider value={value}>
      {children}
      {message ? <Bar key={message.id} message={message} onDismiss={() => setMessage(null)} /> : null}
    </SnackbarContext.Provider>
  )
}

function Bar({ message, onDismiss }: { message: Message; onDismiss: () => void }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const route: string | undefined = useSegments()[0]
  const gap = route !== undefined && RAISED_ROUTES.includes(route) ? RAISED_BOTTOM_GAP : BOTTOM_GAP
  return (
    <Animated.View
      entering={enterUp()}
      exiting={fadeOut()}
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { bottom: insets.bottom + gap }]}
      pointerEvents="box-none"
    >
      <View style={[styles.bar, { backgroundColor: theme.inverseSurface }]}>
        <Text variant="bodyMedium" color={theme.inverseOnSurface} style={styles.text}>
          {message.text}
        </Text>
        {message.actionLabel ? (
          <PressableScale
            accessibilityRole="button"
            onPress={() => {
              message.onAction?.()
              onDismiss()
            }}
            style={styles.action}
          >
            <Text variant="labelLarge" color={theme.inversePrimary}>
              {message.actionLabel}
            </Text>
          </PressableScale>
        ) : null}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  bar: {
    minHeight: 48,
    borderRadius: radius.xs,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    boxShadow: '0px 3px 8px rgba(0, 0, 0, 0.2)',
  },
  text: { flex: 1, paddingVertical: 14 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
})
