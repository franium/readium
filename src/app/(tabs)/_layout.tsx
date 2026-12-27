import { Tabs } from 'expo-router/tabs'
import { useReducedMotion } from 'react-native-reanimated'
import { StorageBanner } from '@/library/StorageBanner'
import { NavigationBar, TABS } from '@/ui/NavigationBar'
import { FADE_THROUGH_SPEC, forFadeThrough } from '@/ui/tab-transition'
import { useTheme } from '@/ui/theme'

export default function TabsLayout() {
  const theme = useTheme()
  const reduceMotion = useReducedMotion()

  return (
    <Tabs
      // Back from Buscar returns to the tab it was opened from.
      backBehavior="history"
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
      {TABS.map(({ name, title }) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  )
}
