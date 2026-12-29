// One weight at a time: the packages' index would bundle every weight they have.
import { Commissioner_400Regular } from '@expo-google-fonts/commissioner/400Regular'
import { Commissioner_500Medium } from '@expo-google-fonts/commissioner/500Medium'
import { Commissioner_600SemiBold } from '@expo-google-fonts/commissioner/600SemiBold'
import { Commissioner_700Bold } from '@expo-google-fonts/commissioner/700Bold'
import { CrimsonPro_600SemiBold } from '@expo-google-fonts/crimson-pro/600SemiBold'
import { CrimsonPro_700Bold } from '@expo-google-fonts/crimson-pro/700Bold'
import { MaterialSymbols_400Regular } from '@expo-google-fonts/material-symbols/400Regular'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router/stack'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { Celebrations } from '@/library/Celebrations'
import { AppCrash, ScreenCrash } from '@/library/CrashScreen'
import { FinishProvider } from '@/library/FinishCelebration'
import { LibraryProvider, useLibraryReady } from '@/library/LibraryProvider'
import { ReadingReminder } from '@/library/ReadingReminder'
import { SessionNotice } from '@/library/SessionNotice'
import { SagaWatcher } from '@/library/SagaNews'
import { LoanReminders } from '@/library/LoanReminders'
import { ClassifyLibrary } from '@/transfer/ClassifyLibrary'
import { DriveAutoBackup } from '@/transfer/DriveAutoBackup'
import { BackdropTarget } from '@/ui/Backdrop'
import { OverlayProvider } from '@/ui/Overlay'
import { SnackbarProvider } from '@/ui/Snackbar'
import { useTheme } from '@/ui/theme'
import { HomeWidget } from '@/widgets/HomeWidget'

SplashScreen.preventAutoHideAsync().catch(() => {})

/** A screen that fails leaves the rest standing; a failure of the app itself takes the whole window. */
export const unstable_settings = { screenErrorBoundary: ScreenCrash }
export { AppCrash as ErrorBoundary }

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Commissioner_400Regular,
    Commissioner_500Medium,
    Commissioner_600SemiBold,
    Commissioner_700Bold,
    CrimsonPro_600SemiBold,
    CrimsonPro_700Bold,
    MaterialSymbols_400Regular,
  })

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LibraryProvider>
          {/* Around the snackbar too: what a dialog blurs covers everything outside it. */}
          <BackdropTarget>
            <SnackbarProvider>
              <OverlayProvider>
                <AppStack fontsLoaded={fontsLoaded} />
              </OverlayProvider>
            </SnackbarProvider>
          </BackdropTarget>
        </LibraryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

function AppStack({ fontsLoaded }: { fontsLoaded: boolean }) {
  const theme = useTheme()
  const libraryReady = useLibraryReady()
  const ready = fontsLoaded && libraryReady

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.surface).catch(() => {})
  }, [theme.surface])

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])

  if (!ready) return null

  return (
    <FinishProvider>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <ClassifyLibrary />
      <DriveAutoBackup />
      <ReadingReminder />
      <LoanReminders />
      <SessionNotice />
      <SagaWatcher />
      <Celebrations />
      <HomeWidget />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.surface },
          // The system's own Android 13+ transition. patches/react-native-screens softens the fade
          // of the page that leaves on Back, which AOSP cuts in 83ms.
          animation: 'default',
        }}
      >
        <Stack.Screen name="(tabs)" />
        {/* Fades so the cover can fly from the list into the hero (see cover-flight). */}
        <Stack.Screen name="book/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="profile" />
        <Stack.Screen name="collection/[id]" />
        <Stack.Screen name="collection-books" />
        <Stack.Screen name="assign" />
        <Stack.Screen name="series/[id]" />
        <Stack.Screen name="series-books" />
        <Stack.Screen name="history" />
        <Stack.Screen name="year/[year]" />
        <Stack.Screen name="quotes" />
        <Stack.Screen name="cards/[id]" />
        <Stack.Screen name="card/[id]" />
        <Stack.Screen name="stats" />
        <Stack.Screen name="lent" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="edit-book" />
        <Stack.Screen name="backup" />
        <Stack.Screen name="goodreads-import" />
        <Stack.Screen name="hardcover" />
        <Stack.Screen name="mark-read" />
        <Stack.Screen name="what-next" />
        <Stack.Screen name="habits" />
        <Stack.Screen name="masterpieces" />
        <Stack.Screen name="new-challenge" />
        <Stack.Screen name="challenge/[id]" />
        <Stack.Screen name="session" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </FinishProvider>
  )
}
