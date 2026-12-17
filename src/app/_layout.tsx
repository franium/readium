import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold } from '@expo-google-fonts/manrope'
import { MaterialSymbols_400Regular } from '@expo-google-fonts/material-symbols/400Regular'
import { PlayfairDisplay_600SemiBold, PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router/stack'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { FinishProvider } from '@/library/FinishCelebration'
import { LibraryProvider, useLibraryReady } from '@/library/LibraryProvider'
import { ClassifyLibrary } from '@/transfer/ClassifyLibrary'
import { DriveAutoBackup } from '@/transfer/DriveAutoBackup'
import { HardcoverProgressSync } from '@/transfer/HardcoverProgressSync'
import { OverlayProvider } from '@/ui/Overlay'
import { SnackbarProvider } from '@/ui/Snackbar'
import { useTheme } from '@/ui/theme'

SplashScreen.preventAutoHideAsync().catch(() => {})

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    MaterialSymbols_400Regular,
  })

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <LibraryProvider>
          <SnackbarProvider>
            <OverlayProvider>
              <AppStack fontsLoaded={fontsLoaded} />
            </OverlayProvider>
          </SnackbarProvider>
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
      <HardcoverProgressSync />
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
        <Stack.Screen name="search" />
        <Stack.Screen name="collections" />
        <Stack.Screen name="collection/[id]" />
        <Stack.Screen name="collection-books" />
        <Stack.Screen name="assign" />
        <Stack.Screen name="series/index" />
        <Stack.Screen name="series/[id]" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="backup" />
        <Stack.Screen name="goodreads-import" />
        <Stack.Screen name="hardcover" />
        <Stack.Screen name="hardcover-import" />
        <Stack.Screen name="mark-read" />
        <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </FinishProvider>
  )
}
