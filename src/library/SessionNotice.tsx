import * as Notifications from 'expo-notifications'
// By name: the lint rule does not see this enum through the namespace.
import { AndroidImportance } from 'expo-notifications'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useLibrary, useSettings } from './LibraryProvider'
import { activeSession, SESSION_KEY, sessionNotice } from './session'

const CHANNEL = 'reading-session'
const ID = 'reading-session'

// Leaving the app, Android may still take it for open, and then this decides. The rest stay as they
// were: not shown while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const show = request.identifier === ID
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false }
  },
})

/** Asks for the permission with the first sitting, when it is plain what for; Android itself stops asking after a no. */
export async function askForSessionNotice(): Promise<void> {
  try {
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync()
    if (granted || !canAskAgain) return
    // Android 13+ only asks once a channel exists.
    await createChannel()
    await Notifications.requestPermissionsAsync()
  } catch (error) {
    console.warn('[session] permission failed', error)
  }
}

/** Silent: it is there to be found, not to call. */
const createChannel = () => Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Sesión de lectura en marcha', importance: AndroidImportance.LOW })

/**
 * While a sitting is being timed and Readium is out of sight, a notification says so and leads back to
 * the clock. It goes as soon as the app is open again. Renders nothing.
 */
export function SessionNotice() {
  const router = useRouter()
  const library = useLibrary()
  const settings = useSettings()

  useEffect(() => {
    let work: Promise<void> = Promise.resolve()
    const next = (task: () => Promise<void>) => {
      work = work.then(task).catch((error: unknown) => console.warn('[session] notification failed', error))
    }
    const clear = () => next(() => Notifications.dismissNotificationAsync(ID))
    const show = () => {
      const session = activeSession(settings.text(SESSION_KEY), library.get)
      const book = session && library.get(session.bookId)
      if (!session || !book) return
      const { title, body } = sessionNotice(session, book, Date.now())
      next(async () => {
        if (!(await Notifications.getPermissionsAsync()).granted) return
        await createChannel()
        // Back already, while the permission was being looked up.
        if (AppState.currentState === 'active') return
        await Notifications.scheduleNotificationAsync({ identifier: ID, content: { title, body, sticky: true, autoDismiss: true }, trigger: { channelId: CHANNEL } })
      })
    }
    clear()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') clear()
      else if (state === 'background') show()
    })
    return () => subscription.remove()
  }, [library, settings])

  // The tap that opened the app counts too.
  const response = Notifications.useLastNotificationResponse()
  const tapped = response?.notification.request.identifier === ID
  useEffect(() => {
    if (!tapped) return
    Notifications.clearLastNotificationResponse()
    if (activeSession(settings.text(SESSION_KEY), library.get)) router.navigate('/session')
  }, [tapped, library, settings, router])

  return null
}
