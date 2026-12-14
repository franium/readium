# Google Drive backup setup

The Drive backup signs in with `@react-native-google-signin/google-signin` and stores one file, `readium-backup.json`, in the Drive app data folder (scope `https://www.googleapis.com/auth/drive.appdata`). Google only lets the app sign in once a Google Cloud project knows its package name and signing certificates.

## One-time Google Cloud setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project (or reuse one) and enable the **Google Drive API**.
2. Configure the **OAuth consent screen**: app name "Readium", support email, link to `PRIVACY.md`, and add the scope `.../auth/drive.appdata`. While the app is in *Testing*, add your Google account as a test user.
3. Create one **OAuth client ID of type Android** per signing certificate, all with package name `com.franium.readium`:
   - **Debug** (local `expo run:android`): SHA-1 from `cd android && ./gradlew signingReport` after `npx expo prebuild`, or from `npx @react-native-google-signin/config-doctor`.
   - **Upload key** (the release keystore used by CI): `keytool -list -v -keystore <release.keystore> -alias <alias>`.
   - **Play App Signing** (builds installed from Google Play): Play Console → *Test and release* → *App integrity* → *App signing key certificate* → SHA-1.

   Use SHA-1, not SHA-256.
4. Create one **OAuth client ID of type Web application** in the same project (no origins or redirects needed) and set its ID as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: in `.env.local` for local builds and as a repository **variable** for CI. Without it, sign-in failed with `DEVELOPER_ERROR` even with the right SHA-1 (NutriPets passes it too).

## Running it

Google Sign-In is native code, so it does not run in Expo Go. Use a development build: `pnpm android` (`expo run:android`) or an EAS development build.

## Troubleshooting

- **`DEVELOPER_ERROR` (code 10) on sign-in**: the web client ID is missing from the build, or the SHA-1 of the build you installed has no Android OAuth client, or the package name does not match. `npx @react-native-google-signin/config-doctor` checks it.
- **Works locally, fails from Play**: add the Play App Signing SHA-1 (step 3).

## iOS

The app ships on Android only. To build for iOS, add the config plugin with the reversed iOS client ID: `["@react-native-google-signin/google-signin", { "iosUrlScheme": "com.googleusercontent.apps.<id>" }]`. Without `iosUrlScheme` the plugin fails at prebuild, which is why it is not in `app.json` today.
