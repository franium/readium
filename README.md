<img src="assets/icon.png" alt="" width="96" />

# Readium

A personal reading log for Android that answers instantly. Your library lives on your phone, so opening, rating or moving a book never waits for the network. There are no accounts, ads or analytics.

The interface is in Spanish.

## What it does

| Area | Features |
| --- | --- |
| **Library** | Shelves for reading, to read, read and unfinished. Ratings, dates, current page, re-reads and private notes. |
| **Organisation** | Series and topics found automatically and editable by hand, plus your own collections. |
| **Home** | What you are reading, the next volume of a saga you follow, and your yearly goal. |
| **Widget** | The book in your hands, your streak and a shortcut to note the page, on the Android home screen. |
| **Adding books** | Search by title, author or ISBN, scan a barcode, or import from Goodreads. |
| **Backups** | Export to a file, or copy automatically to your own Google Drive. Restoring never deletes a book. |

[PRIVACY.md](PRIVACY.md) (in Spanish) lists exactly what leaves the phone and when.

## Run it locally

You need Node 24, pnpm 12, JDK 17 and the Android SDK, with a device or emulator connected.

```bash
pnpm install
pnpm android
```

The first build compiles native code and can take a long time. After that, `pnpm start` is enough unless a native dependency changes. Expo Go does not work, because the app uses native modules it does not include.

### Optional keys

The app runs without any of these. To use them, put them in `.env.local`, which Git ignores.

| Variable | What it enables |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY` | Your own Google Books quota. Without it, search uses the shared one and falls back to Open Library. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Drive backups. Follow the [setup guide](docs/google-drive-setup.md). |

`EXPO_PUBLIC_` values are built into the app and can be read from it. Restrict the API key in Google Cloud, and never put a secret in one of these variables.

## Check a change

```bash
pnpm test
pnpm typecheck
pnpm lint
```

CI runs the same three checks on every push and pull request.

## Find your way around

| Path | Contents |
| --- | --- |
| `src/app` | Screens, one file per route (Expo Router) |
| `src/library` | Books, series, topics, collections and settings: the rules and their storage |
| `src/search` | Google Books, Open Library and Hardcover |
| `src/transfer` | Backups, imports and background sync |
| `src/ui` | Design system: theme, palette and components |
| `plugins` | Native Android configuration |
| `odd/tasks` | Specs and decision log for each feature |

Three rules explain most of the code:

1. **Memory first.** A change shows at once and is then saved to SQLite through a queue.
2. **Rules stay free of React Native.** Most logic is plain TypeScript, tested with Node's own test runner.
3. **`android/` is generated.** Change `app.json`, `app.config.ts` or `plugins/`, never the folder itself.

[PRODUCT.md](PRODUCT.md) covers the product decisions and visual identity.

## Release

Pushing a tag such as `v1.2.0` builds a signed Android App Bundle, publishes it to GitHub Releases and, if configured, uploads it to Google Play. The required secrets are described at the top of [android-build.yml](.github/workflows/android-build.yml).

To try a build on a phone, run **Android release bundle** by hand from the Actions tab and choose `apk` (or `both`). The APK is attached to a pre-release and never goes to Google Play.

## License

[MIT](LICENSE). Book data comes from [Google Books](https://books.google.com), [Open Library](https://openlibrary.org) and, if you connect it, [Hardcover](https://hardcover.app).
