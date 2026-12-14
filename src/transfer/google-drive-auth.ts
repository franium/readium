import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin'
import { DRIVE_APPDATA_SCOPE, type DriveAuth } from './drive'

/** The user has not connected Google Drive, or Google no longer remembers the sign-in. */
export class DriveNotConnectedError extends Error {
  override name = 'DriveNotConnectedError'
  constructor() {
    super('Google Drive no está conectado')
  }
}

let configured = false
function configure() {
  if (configured) return
  // Only the app data folder: Readium never sees the rest of the user's Drive.
  // Same setup as NutriPets, where Drive sign-in works: pass the project's web client ID.
  // Without it, sign-in from Play failed with DEVELOPER_ERROR despite the right SHA-1.
  GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, scopes: [DRIVE_APPDATA_SCOPE] })
  configured = true
}

/** Opens Google sign-in with the Drive app data permission. Resolves the email, or null when cancelled. */
export async function connectGoogleDrive(): Promise<string | null> {
  configure()
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
  try {
    const response = await GoogleSignin.signIn()
    if (isCancelledResponse(response)) return null
    if (response.data.scopes.includes(DRIVE_APPDATA_SCOPE)) return response.data.user.email
    // The consent screen lets the user untick Drive; ask once more, else stay disconnected.
    const granted = await GoogleSignin.addScopes({ scopes: [DRIVE_APPDATA_SCOPE] })
    if (!granted || isCancelledResponse(granted)) {
      await GoogleSignin.signOut()
      return null
    }
    return granted.data.user.email
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.IN_PROGRESS) return null
    throw error
  }
}

/** Forgets the account and revokes Readium's Drive access. Backups already on Drive stay there. */
export async function disconnectGoogleDrive(): Promise<void> {
  configure()
  try {
    await GoogleSignin.revokeAccess()
  } finally {
    await GoogleSignin.signOut()
  }
}

/** Access tokens for the Drive client, restoring the remembered sign-in after an app restart. */
export const googleDriveAuth: DriveAuth = {
  async accessToken() {
    configure()
    if (!GoogleSignin.getCurrentUser()) {
      const response = await GoogleSignin.signInSilently()
      if (isNoSavedCredentialFoundResponse(response)) throw new DriveNotConnectedError()
    }
    return (await GoogleSignin.getTokens()).accessToken
  },
  async invalidate(token) {
    await GoogleSignin.clearCachedAccessToken(token)
  },
}
