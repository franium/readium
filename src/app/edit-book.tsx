import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { KeyboardAvoidingView, StyleSheet, TextInput, View, type TextInputProps } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { findDuplicate, SHELF_LABEL } from '@/library/book'
import { CoverSearchSheet } from '@/library/CoverSearch'
import { formOf, readDetails, TITLE_MAX, type DetailsErrors, type DetailsForm } from '@/library/details'
import { useBook, useBooks, useLibrary, useSettings } from '@/library/LibraryProvider'
import { pickCover } from '@/library/pick-photo'
import { keepCover } from '@/library/sharper-cover'
import { Button } from '@/ui/Button'
import { Cover } from '@/ui/Cover'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const digits = (text: string) => text.replace(/[^\d]/g, '')

/** Corrects what the catalogue says of a saved book or, without an id, adds one that no catalogue has. */
export default function EditBookScreen() {
  const { id, title, isbn } = useLocalSearchParams<{ id?: string; title?: string; isbn?: string }>()
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const library = useLibrary()
  const settings = useSettings()
  const books = useBooks()
  const book = useBook(id)
  const showSnackbar = useSnackbar()
  const [form, setForm] = useState<DetailsForm>(() => formOf(book, { title, isbn }))
  const [cover, setCover] = useState(book?.coverUrl ?? null)
  const [errors, setErrors] = useState<DetailsErrors>({})
  /** What to look covers up by: the form as it was when asked. */
  const [searching, setSearching] = useState<{ title: string; authors: string[] } | null>(null)

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/library'))

  const set = (field: keyof DetailsForm) => (text: string) => {
    setForm((before) => ({ ...before, [field]: text }))
    setErrors((before) => ({ ...before, [field]: undefined }))
  }

  const chooseCover = async () => {
    try {
      const picked = await pickCover()
      if (!picked) return
      setCover(picked)
      haptic.confirm()
    } catch (error) {
      if (__DEV__) console.warn('Cover failed:', error)
      showSnackbar('No se pudo usar esa foto. Prueba con otra.')
    }
  }

  const searchCover = () => {
    const wanted = form.title.trim()
    if (wanted === '') return setErrors((before) => ({ ...before, title: 'Escribe el título para buscar su portada.' }))
    setSearching({ title: wanted, authors: form.authors.split(',').map((name) => name.trim()).filter(Boolean) })
  }

  const save = () => {
    const { details, errors: problems } = readDetails(form, cover, book?.currentPage ?? null)
    if (problems) return setErrors(problems)
    if (book) {
      library.editDetails(book.id, details)
      // A cover chosen by hand is never swapped for a sharper one.
      if (details.coverUrl !== book.coverUrl) keepCover(settings, book.id)
      haptic.confirm()
      goBack()
      showSnackbar('Datos guardados', { label: 'Deshacer', onPress: () => library.restore(book) })
      return
    }
    const info = { ...details, id: `own:${Date.now()}`, description: null }
    const known = findDuplicate(books, info)
    if (!known) library.add(info, 'want')
    haptic.confirm()
    router.replace({ pathname: '/book/[id]', params: { id: known?.id ?? info.id } })
    showSnackbar(known ? `Ya lo tienes en ${SHELF_LABEL[known.shelf]}` : 'Añadido a Por leer')
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar
        title={book ? 'Editar libro' : 'Añadir a mano'}
        onBack={goBack}
        scrollY={scrollY}
        trailing={<Button label="Guardar" variant="text" onPress={save} />}
      />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <Animated.ScrollView
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        >
          <View style={styles.cover}>
            <Cover uri={cover} title={form.title.trim() || 'Sin título'} width={128} />
            <View style={styles.coverActions}>
              <Button label="Buscar portada" variant="tonal" icon="search" onPress={searchCover} style={styles.coverAction} />
              <Button label="De tu galería" variant="tonal" icon="add_a_photo" onPress={chooseCover} style={styles.coverAction} />
            </View>
          </View>
          <Field label="Título" error={errors.title}>
            {(style) => (
              <TextInput
                {...style}
                testID="field-title"
                value={form.title}
                onChangeText={set('title')}
                maxLength={TITLE_MAX}
                autoCapitalize="sentences"
                autoFocus={!book && form.title === ''}
                accessibilityLabel="Título"
              />
            )}
          </Field>
          <Field label="Autor" hint="Si son varios, sepáralos con comas.">
            {(style) => (
              <TextInput {...style} value={form.authors} onChangeText={set('authors')} maxLength={TITLE_MAX} autoCapitalize="words" accessibilityLabel="Autor" />
            )}
          </Field>
          <View style={styles.pair}>
            <Field label="Páginas" error={errors.pages}>
              {(style) => (
                <TextInput {...style} testID="field-pages" value={form.pages} onChangeText={(text) => set('pages')(digits(text))} keyboardType="number-pad" maxLength={6} accessibilityLabel="Páginas" />
              )}
            </Field>
            <Field label="Año" error={errors.year}>
              {(style) => (
                <TextInput {...style} value={form.year} onChangeText={(text) => set('year')(digits(text))} keyboardType="number-pad" maxLength={4} accessibilityLabel="Año de publicación" />
              )}
            </Field>
          </View>
          <Field label="ISBN" error={errors.isbn}>
            {(style) => (
              // Not a number pad: an ISBN-10 may end in X.
              <TextInput {...style} value={form.isbn} onChangeText={set('isbn')} maxLength={20} autoCapitalize="characters" accessibilityLabel="ISBN" />
            )}
          </Field>
        </Animated.ScrollView>
      </KeyboardAvoidingView>
      {searching ? (
        <CoverSearchSheet
          {...searching}
          current={cover}
          onPick={(url) => {
            setCover(url)
            setSearching(null)
          }}
          onClose={() => setSearching(null)}
        />
      ) : null}
    </View>
  )
}

type InputLook = Pick<TextInputProps, 'style' | 'selectionColor' | 'cursorColor'>

/** A labelled field, with what is wrong with it under it. */
function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (look: InputLook) => ReactNode }) {
  const theme = useTheme()
  const note = error ?? hint
  return (
    <View style={styles.field}>
      <Text variant="titleSmall" color={theme.onSurfaceVariant}>
        {label}
      </Text>
      {children({
        selectionColor: `${theme.primary}55`,
        cursorColor: theme.primary,
        style: [
          styles.input,
          typescale.bodyLarge,
          { color: theme.onSurface, backgroundColor: theme.surfaceContainer, borderColor: error ? theme.error : 'transparent' },
        ],
      })}
      {note ? (
        <Text variant="bodySmall" color={error ? theme.error : theme.onSurfaceVariant} accessibilityLiveRegion={error ? 'polite' : undefined}>
          {note}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, gap: spacing.xl },
  cover: { alignItems: 'center', gap: spacing.lg },
  // Side by side while both labels fit on one line; otherwise one below the other.
  coverActions: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', gap: spacing.sm },
  coverAction: { flexGrow: 1, paddingHorizontal: spacing.md },
  // One under the other with large text.
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  field: { flexGrow: 1, flexBasis: 130, gap: spacing.sm },
  input: { minHeight: 56, borderRadius: radius.lg, borderWidth: 2, paddingHorizontal: spacing.lg },
})
