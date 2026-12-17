import { Tabs } from 'expo-router/tabs'
import { useReducedMotion } from 'react-native-reanimated'
import { StorageBanner } from '@/library/StorageBanner'
import { NavigationBar } from '@/ui/NavigationBar'
import { FADE_THROUGH_SPEC, forFadeThrough } from '@/ui/tab-transition'
import { useTheme } from '@/ui/theme'

export default function TabsLayout() {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()

  return (
    <Tabs
      tabBar={(props) => (
        <>
          <StorageBanner />
          <NavigationBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: theme.surface },
        // Material fade through between top-level destinations, as Android 16 navigation bars do.
        ...(reduceMotion ? {} : { transitionSpec: FADE_THROUGH_SPEC, sceneStyleInterpolator: forFadeThrough }),
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="library" options={{ title: 'Biblioteca' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  )
}
