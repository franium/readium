# Google Drive backup setup

The Drive backup signs in with `@react-native-google-signin/google-signin` and stores one file, `readium-backup.json`, in the Drive app data folder (scope `https://www.googleapis.com/auth/drive.appdata`). Google only lets the app sign in once a Google Cloud project knows its package name and signing certificates.

## One-time Google Cloud setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project (or reuse one) and enable the **Google Drive API**.
2. Configure the **OAuth consent screen**: app name "Readium", support email, link to `PRIVACY.md`, and add the scope `.../auth/drive.appdata`. While the app is in *Testing*, add your Google account as a test user.
3. Create one **OAuth client ID of type Android** per signing certificate, all with package name `com.franium.readium`:
   - **Debug** (local `expo run:android`): SHA-1 from `cd android && ./gradlew signingReport` after `npx expo prebuild`, or from `npx @react-native-google-signin/config-doctor`.
   - **Upload key** (the release keystore used by CI): `keytool -list -v -keystore <release.keystore> -alias <alias>`.
   - **Google Play** (builds installed from Play): **three** SHA-1s, see below.

   Each client takes one SHA-1 (not SHA-256), so you end up with several Android clients.

   **The three Google Play keys.** Play signs the app with a different key depending on the phone's Android version. Find them in Play Console → *Test and release* → *App integrity* → app signing:

   | Play Console section | Used on |
   | --- | --- |
   | *Previous app signing keys* | Android 16 and lower |
   | *App signing key* → *Classical key* | Android 17 and higher |
   | *App signing key* → *Post-quantum key* | Android 17 and higher |

   Do not register only the key marked "In use": sign-in would fail on Android 16 and lower. The previous key has no copy button; download its certificate and run `keytool -printcert -file <certificate>.der` to read the SHA-1.
4. Create one **OAuth client ID of type Web application** in the same project (no origins or redirects needed) and set its ID as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`: in `.env.local` for local builds and as a repository **variable** for CI.

## Running it

Google Sign-In is native code, so it does not run in Expo Go. Use a development build: `pnpm android` (`expo run:android`) or an EAS development build.

## Troubleshooting

- **`DEVELOPER_ERROR` (code 10) on sign-in**: Google does not recognise the installed app. Check, in this order:
  1. All three Google Play SHA-1s are registered (step 3). This was the cause in December 2026: the key for Android 16 and lower was missing.
  2. The Android clients use package `com.franium.readium` and are in the same project as the web client (their IDs start with the same number).
  3. The installed build includes `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.

  Changes in Google Cloud need no new build, but can take from minutes to a few hours to apply.
- **Works locally, fails from Play**: same cause, a Google Play SHA-1 is missing.

## iOS

The app ships on Android only. To build for iOS, add the config plugin with the reversed iOS client ID: `["@react-native-google-signin/google-signin", { "iosUrlScheme": "com.googleusercontent.apps.<id>" }]`. Without `iosUrlScheme` the plugin fails at prebuild, which is why it is not in `app.json` today.
