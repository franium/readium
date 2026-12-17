import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { useTheme } from '@/ui/theme'

/** A link that matches no screen (an old shortcut, a mistyped address). */
export default function NotFoundScreen() {
  const router = useRouter()
  const theme = useTheme()
  return (
    <View style={[styles.root, { backgroundColor: theme.surface }]}>
      <EmptyState
        icon="menu_book"
        title="Esta página no existe"
        body="El enlace no lleva a ninguna parte de Readium. Tus libros siguen en su sitio."
        action={<Button label="Ir a Inicio" variant="tonal" icon="home" onPress={() => router.replace('/')} />}
      />
    </View>
  )
}

const styles = StyleSheet.create({ root: { flex: 1, justifyContent: 'center' } })
