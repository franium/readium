<p align="center">
  <img src="assets/icon.png" alt="" width="96" />
</p>

<h1 align="center">Readium</h1>

<p align="center">
  <strong>Your reading log, on your phone. Instant, private and free.</strong><br />
  For Android · Interface in Spanish · No accounts, no ads, no tracking
</p>

<p align="center">
  <a href="https://github.com/franium/readium/releases"><strong>Download for Android</strong></a>
  ·
  <a href="#what-you-can-do">What you can do</a>
  ·
  <a href="PRIVACY.md">Privacy</a>
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Inicio: the next book to read and the week's reading streak" width="250" />
  <img src="docs/screenshots/library.jpg" alt="Biblioteca: the books waiting on Por leer, as covers, in dark mode" width="250" />
  <img src="docs/screenshots/series.jpg" alt="Series: the sagas being followed and those not started yet" width="250" />
</p>

## Why Readium

- **It never makes you wait.** Your library lives on your phone, so opening, rating or moving a book is instant, even offline.
- **It is yours.** No account to create, no ads and no analytics. [PRIVACY.md](PRIVACY.md) (in Spanish) lists exactly what leaves the phone and when.
- **It keeps your books safe.** Copy them automatically to your own Google Drive, or to a file wherever you like. Restoring never deletes a book.

## What you can do

**Add books in seconds.** Search by title, author or ISBN, scan the barcode with the camera, share a book from Amazon, Goodreads or a bookshop straight to Readium, or bring your whole Goodreads library.

**Keep track of your reading.** Shelves for Leyendo, Por leer, Leídos and the books you left unfinished. Note where you are by page, by percentage for ebooks or by time for audiobooks, and Readium tells you when you will finish.

**Stay on a streak.** A daily reminder if you want one, a reading streak, encouraging messages and a yearly goal, all on Inicio and on a home screen widget.

**Follow your sagas.** Series are found on their own and named in Spanish. Readium suggests the next volume, shows the ones you are missing and lets you know when a new one comes out.

**Remember what you read.** Half-star ratings, private notes, favourite quotes, re-reads, your full history and statistics year by year, with your year as a picture to share.

**Look after your own copies.** Paper, ebook or audiobook, a wish list of books you want to get, and who you lent each book to, with a reminder when it has been away too long.

<p align="center">
  <img src="docs/screenshots/year.jpg" alt="Tu 2026: nine of ten books read this year, on pace, in dark mode" width="250" />
  <img src="docs/screenshots/profile.jpg" alt="Perfil: books read, pages, five-star books and the yearly goal" width="250" />
  <img src="docs/screenshots/backup.jpg" alt="Copias de seguridad: automatic copy to Google Drive, or to a file" width="250" />
</p>

## Install it

1. Open [Releases](https://github.com/franium/readium/releases) on your Android phone and download the latest `.apk` file.
2. Open it. Android may ask you to allow installing apps from your browser or file manager: allow it for that app only.
3. Open Readium and add your first book. To move from another phone, restore a copy from Google Drive or from a file.

Readium needs Android 7 or later. It is not on Google Play yet.

## For developers

### Run it locally

You need Node 24, pnpm 12, JDK 17 and the Android SDK, with a device or emulator connected.

```bash
pnpm install
pnpm android
```

The first build compiles native code and can take a long time. After that, `pnpm start` is enough unless a native dependency changes. Expo Go does not work, because the app uses native modules it does not include.

#### Optional keys

The app runs without any of these. To use them, put them in `.env.local`, which Git ignores.

| Variable | What it enables |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY` | Your own Google Books quota. Without it, search uses the shared one and falls back to Open Library. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Drive backups. Follow the [setup guide](docs/google-drive-setup.md). |

`EXPO_PUBLIC_` values are built into the app and can be read from it. Restrict the API key in Google Cloud, and never put a secret in one of these variables.

### Check a change

```bash
pnpm test
pnpm typecheck
pnpm lint
```

CI runs the same three checks on every push and pull request.

### Find your way around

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

### Release

Pushing a tag such as `v1.2.0` builds a signed Android App Bundle, publishes it to GitHub Releases and, if configured, uploads it to Google Play. The required secrets are described at the top of [android-build.yml](.github/workflows/android-build.yml).

To try a build on a phone, run **Android release bundle** by hand from the Actions tab and choose `apk` (or `both`). The APK is attached to a pre-release and never goes to Google Play.

## License

[MIT](LICENSE). Book data comes from [Google Books](https://books.google.com), [Open Library](https://openlibrary.org) and, if you connect it, [Hardcover](https://hardcover.app).
