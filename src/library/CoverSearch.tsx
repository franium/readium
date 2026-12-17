import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { fetchCovers } from '@/search/covers'
import { getJson } from '@/search/open-library-client'
import { searchClient } from '@/search/useBookSearch'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { DialogFrame, dialogActions } from '@/ui/Dialog'
import { haptic } from '@/ui/haptics'
import { LoadingIndicator } from '@/ui/LoadingIndicator'
import { PressableScale } from '@/ui/PressableScale'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'

const COLUMNS = 3

type Props = {
  title: string
  authors: string[]
  /** The cover the book has now. */
  current: string | null
  onPick: (url: string) => void
  onClose: () => void
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'done'; covers: string[] }

/** The covers Google Books and Open Library have of a book: tap one to take it. Mount it only while it is open. */
export function CoverSearchSheet({ title, authors, current, onPick, onClose }: Props) {
  const theme = useTheme()
  const { width, height } = useWindowDimensions()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const author = authors[0]
  const coverWidth = Math.floor((width - spacing.gutter * 2 - spacing.md * (COLUMNS - 1)) / COLUMNS)

  useEffect(() => {
    let open = true
    fetchCovers({ title, authors: author ? [author] : [] }, { search: (query) => searchClient.search(query), getJson }).then(
      (covers) => open && setState({ status: 'done', covers }),
      () => open && setState({ status: 'error' }),
    )
    return () => {
      open = false
    }
  }, [title, author, attempt])

  return (
    <DialogFrame placement="sheet" onDismiss={onClose}>
      {(leave) => (
        <>
          <View>
            <Text variant="headlineSmall" accessibilityRole="header">
              Elige una portada
            </Text>
            <Text variant="bodyMedium" color={theme.onSurfaceVariant} numberOfLines={1}>
              {[title, author].filter(Boolean).join(' · ')}
            </Text>
          </View>
          {state.status === 'loading' ? (
            <View style={styles.message}>
              <LoadingIndicator label="Buscando portadas" />
            </View>
          ) : state.status === 'error' || state.covers.length === 0 ? (
            <Text variant="bodyLarge" color={theme.onSurfaceVariant} accessibilityLiveRegion="polite" style={styles.message}>
              {state.status === 'error'
                ? 'No se pudo buscar. Revisa tu conexión.'
                : 'No encontramos portadas. Revisa el título y el autor, o elige una de tu galería.'}
            </Text>
          ) : (
            // Part of a row shows at the bottom, so it is plain that there is more.
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.55 }}>
              <View style={styles.grid}>
                {state.covers.map((url, index) => (
                  <PressableScale
                    key={url}
                    accessibilityRole="button"
                    accessibilityLabel={`Portada ${index + 1} de ${state.covers.length}${url === current ? ', la actual' : ''}`}
                    onPress={() => {
                      haptic.confirm()
                      leave(() => onPick(url))
                    }}
                    pressedScale={0.96}
                    style={[styles.option, { borderColor: url === current ? theme.primary : 'transparent' }]}
                  >
                    <Cover uri={url} title={title} width={coverWidth - BORDER * 2} />
                  </PressableScale>
                ))}
              </View>
            </ScrollView>
          )}
          <View style={dialogActions}>
            <Button label="Cancelar" variant="text" onPress={() => leave(onClose)} />
            {state.status === 'error' ? (
              <Button
                label="Reintentar"
                variant="tonal"
                onPress={() => {
                  setState({ status: 'loading' })
                  setAttempt((n) => n + 1)
                }}
              />
            ) : null}
          </View>
        </>
      )}
    </DialogFrame>
  )
}

const BORDER = 3

const styles = StyleSheet.create({
  message: { alignItems: 'center', paddingVertical: spacing.xxl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  option: { borderWidth: BORDER, borderRadius: radius.md },
})
