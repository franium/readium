import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Avatar } from '@/library/Avatar'
import { useProfile } from '@/library/LibraryProvider'
import { pickProfilePhoto } from '@/library/pick-photo'
import { Button } from '@/ui/Button'
import { haptic } from '@/ui/haptics'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, typescale, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'

const NAME_MAX = 40

/** The reader's photo and name. Both are optional and save themselves. */
export default function EditProfileScreen() {
  const router = useRouter()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const { name, photo, setName, setPhoto } = useProfile()
  const showSnackbar = useSnackbar()
  const [text, setText] = useState(name ?? '')
  const latest = useRef(text)
  // Leaving with the keyboard open does not always blur the field.
  useEffect(() => () => setName(latest.current), [setName])

  const choosePhoto = async () => {
    try {
      const picked = await pickProfilePhoto()
      if (!picked) return
      setPhoto(picked)
      haptic.confirm()
    } catch (error) {
      if (__DEV__) console.warn('Profile photo failed:', error)
      showSnackbar('No se pudo usar esa foto. Prueba con otra.')
    }
  }

  const removePhoto = () => {
    const before = photo
    setPhoto(null)
    showSnackbar('Foto quitada', { label: 'Deshacer', onPress: () => setPhoto(before) })
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar title="Editar perfil" onBack={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} scrollY={scrollY} />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
      >
        <View style={styles.photo}>
          <Avatar size={128} />
          <View style={styles.photoActions}>
            <Button label={photo ? 'Cambiar foto' : 'Elegir foto'} variant="tonal" icon="add_a_photo" onPress={choosePhoto} />
            {photo ? <Button label="Quitar" variant="text" onPress={removePhoto} /> : null}
          </View>
        </View>
        <View style={styles.field}>
          <Text variant="titleSmall" color={theme.onSurfaceVariant}>
            Nombre
          </Text>
          <TextInput
            value={text}
            onChangeText={(next) => {
              latest.current = next
              setText(next)
            }}
            onBlur={() => setName(latest.current)}
            maxLength={NAME_MAX}
            autoCapitalize="words"
            autoComplete="name"
            returnKeyType="done"
            placeholder="Cómo quieres que te llamemos"
            placeholderTextColor={theme.onSurfaceVariant}
            accessibilityLabel="Nombre"
            selectionColor={theme.primary}
            cursorColor={theme.primary}
            style={[styles.input, typescale.bodyLarge, { color: theme.onSurface, backgroundColor: theme.surfaceContainer }]}
          />
        </View>
        <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
          Tu foto y tu nombre se guardan en este teléfono y en tus copias de seguridad. Nadie más los ve.
        </Text>
      </Animated.ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, gap: spacing.xl },
  photo: { alignItems: 'center', gap: spacing.lg },
  photoActions: { flexDirection: 'row', gap: spacing.sm },
  field: { gap: spacing.sm },
  input: { minHeight: 56, borderRadius: radius.lg, paddingHorizontal: spacing.lg },
})
