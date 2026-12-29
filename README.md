<p align="center">
  <img src="assets/icon.png" alt="" width="96" />
</p>

<h1 align="center">Readium</h1>

<p align="center">
  <strong>Tu diario de lectura, en tu móvil. Al instante, privado y gratis.</strong><br />
  Para Android · Sin cuentas, sin anuncios, sin rastreo
</p>

<p align="center">
  <a href="https://github.com/franium/readium/releases"><strong>Descargar para Android</strong></a>
  ·
  <a href="#qué-puedes-hacer">Qué puedes hacer</a>
  ·
  <a href="PRIVACY.md">Privacidad</a>
  ·
  <a href="#english">English</a>
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Inicio: tu próxima lectura y la racha de la semana" width="250" />
  <img src="docs/screenshots/series.jpg" alt="Series: las que sigues y las que tienes por empezar" width="250" />
  <img src="docs/screenshots/profile.jpg" alt="Perfil: libros leídos, páginas y el objetivo del año" width="250" />
</p>

## Por qué Readium

- **Nunca te hace esperar.** Tu biblioteca vive en tu móvil: abrir, puntuar o mover un libro es instantáneo, también sin conexión.
- **Es tuya.** No hay cuenta que crear, ni anuncios, ni analíticas. En [PRIVACY.md](PRIVACY.md) está exactamente qué sale del móvil y cuándo.
- **Tus libros, a salvo.** Se copian solos en tu propio Google Drive, o en un archivo donde tú quieras. Restaurar nunca borra un libro.

## Qué puedes hacer

**Añadir libros en segundos.** Busca por título, autor o ISBN, escanea el código de barras con la cámara, comparte un libro desde Amazon, Goodreads o una librería directamente a Readium, o trae toda tu biblioteca de Goodreads.

**Llevar tu lectura al día.** Estanterías para Leyendo, Por leer, Leídos y los que dejaste a medias. Apunta por dónde vas por página, por porcentaje en los ebooks o por tiempo en los audiolibros, y Readium te dice cuándo lo terminarás. Cronometra tus sesiones y sabrás cuántas páginas lees por hora y cuánto te queda.

**Mantener la racha.** Un recordatorio diario si lo quieres, tu racha de lectura, mensajes de ánimo y un objetivo anual, en Inicio y en un widget para la pantalla de inicio.

**Ponerte retos.** Terminar una serie, rescatar libros que llevan más de un año esperando o conocer autores nuevos: Readium te propone los que encajan con tu biblioteca y lleva la cuenta solo.

**Seguir tus series.** Se reconocen solas y con su nombre en español. Readium te propone el siguiente tomo, te enseña los que te faltan y te avisa cuando sale uno nuevo.

**Decidir qué leer.** ¿No sabes por cuál seguir? Readium te propone uno de tus pendientes según el tema, la longitud o el formato que te apetezca.

**Recordar lo que lees.** Puntuación con cuartos de estrella, tu reseña privada, tus citas favoritas (también las que subrayas en Kindle, desde el PDF que exporta), fichas de personajes, lugares, sucesos e ideas que se unen en un mapa, relecturas, todo tu historial y estadísticas año a año, con tu año o una cita en una imagen para compartir.

**Cuidar tus ejemplares.** En papel, ebook o audiolibro, una lista de deseos con los que quieres conseguir, y a quién le prestaste cada libro, con un aviso si lleva demasiado tiempo fuera.

**Leer de día y de noche.** Modo claro y oscuro, según tenga el móvil.

<p align="center">
  <img src="docs/screenshots/library.jpg" alt="Biblioteca en modo oscuro: los libros de Por leer como portadas" width="250" />
  <img src="docs/screenshots/year.jpg" alt="Inicio en modo oscuro: tu 2026, nueve de diez libros y al ritmo justo" width="250" />
  <img src="docs/screenshots/backup.jpg" alt="Copias de seguridad en modo oscuro: Google Drive o un archivo" width="250" />
</p>

## Instalarla

1. Abre [Releases](https://github.com/franium/readium/releases) en tu móvil Android y descarga el archivo `.apk` más reciente.
2. Ábrelo. Android puede pedirte permiso para instalar apps desde el navegador o el gestor de archivos: dáselo solo a esa app.
3. Abre Readium y añade tu primer libro. Si vienes de otro móvil, restaura una copia desde Google Drive o desde un archivo.

Readium necesita Android 7 o posterior y un móvil con procesador ARM de 64 bits, como casi todos los actuales. Todavía no está en Google Play.

## Para desarrolladores

### Ejecutarla en local

Necesitas Node 24, pnpm 12, JDK 17 y el SDK de Android, con un móvil o un emulador conectado.

```bash
pnpm install
pnpm android
```

La primera compilación compila código nativo y puede tardar bastante. Después basta con `pnpm start`, salvo que cambie una dependencia nativa. Expo Go no sirve, porque la app usa módulos nativos que no incluye.

#### Claves opcionales

La app funciona sin ninguna. Para usarlas, ponlas en `.env.local`, que Git ignora.

| Variable | Qué activa |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY` | Tu propia cuota de Google Books. Sin ella, la búsqueda usa la compartida y recurre a Open Library. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Las copias en Google Drive. Sigue la [guía de configuración](docs/google-drive-setup.md). |

Los valores `EXPO_PUBLIC_` van dentro de la app y se pueden leer desde ella. Restringe la clave en Google Cloud y no pongas nunca un secreto en estas variables.

### Comprobar un cambio

```bash
pnpm test
pnpm typecheck
pnpm lint
```

El CI ejecuta las mismas tres comprobaciones en cada push y pull request. En `main`, además, recorre la app en un emulador con [Maestro](https://maestro.dev): los recorridos están en `.maestro` y, con la app instalada en un emulador, se lanzan con `maestro test .maestro`.

### Orientarse en el código

| Ruta | Contenido |
| --- | --- |
| `src/app` | Pantallas, un archivo por ruta (Expo Router) |
| `src/library` | Libros, series, temas, colecciones y ajustes: las reglas y su almacenamiento |
| `src/search` | Google Books, Open Library y Hardcover |
| `src/transfer` | Copias de seguridad, importaciones y sincronización en segundo plano |
| `src/ui` | Sistema de diseño: tema, paleta y componentes |
| `plugins` | Configuración nativa de Android |
| `odd/tasks` | Especificaciones y registro de decisiones de cada función |

Tres reglas explican casi todo el código:

1. **Primero la memoria.** Un cambio se ve al momento y luego se guarda en SQLite a través de una cola.
2. **Las reglas no dependen de React Native.** Casi toda la lógica es TypeScript plano, probado con el test runner de Node.
3. **`android/` se genera.** Se cambia `app.json`, `app.config.ts` o `plugins/`, nunca la carpeta.

[PRODUCT.md](PRODUCT.md) recoge las decisiones de producto y la identidad visual.

### Publicar

Al subir una etiqueta como `v1.2.0` se compilan un Android App Bundle y un APK firmados, se publican en GitHub Releases y, si está configurado, el bundle se sube a Google Play. Los secretos necesarios se explican al principio de [android-build.yml](.github/workflows/android-build.yml).

Para probar una build en el móvil, lanza a mano **Android release bundle** desde la pestaña Actions y elige `apk` (o `both`). El APK se adjunta a una pre-release y nunca va a Google Play.

## Licencia

[MIT](LICENSE). Los datos de los libros vienen de [Google Books](https://books.google.com), [Open Library](https://openlibrary.org) y, si la conectas, [Hardcover](https://hardcover.app).

---

## English

**Your reading log, on your phone. Instant, private and free.** For Android. The app's interface is in Spanish. [Download it from Releases](https://github.com/franium/readium/releases).

### Why Readium

- **It never makes you wait.** Your library lives on your phone, so opening, rating or moving a book is instant, even offline.
- **It is yours.** No account to create, no ads and no analytics. [PRIVACY.md](PRIVACY.md) (in Spanish) lists exactly what leaves the phone and when.
- **It keeps your books safe.** Copy them automatically to your own Google Drive, or to a file wherever you like. Restoring never deletes a book.

### What you can do

**Add books in seconds.** Search by title, author or ISBN, scan the barcode with the camera, share a book from Amazon, Goodreads or a bookshop straight to Readium, or bring your whole Goodreads library.

**Keep track of your reading.** Shelves for Leyendo, Por leer, Leídos and the books you left unfinished. Note where you are by page, by percentage for ebooks or by time for audiobooks, and Readium tells you when you will finish. Time your sessions to see how many pages you read an hour and how long is left.

**Stay on a streak.** A daily reminder if you want one, a reading streak, encouraging messages and a yearly goal, all on Inicio and on a home screen widget.

**Follow your series.** They are found on their own and named in Spanish. Readium suggests the next volume, shows the ones you are missing and lets you know when a new one comes out.

**Decide what to read.** Not sure which one is next? Readium suggests one of your waiting books by topic, length or format.

**Remember what you read.** Quarter-star ratings, your private review, favourite quotes (Kindle highlights too, from the PDF it exports), cards for characters, places, events and ideas joined in a map, re-reads, your full history and statistics year by year, with your year or a quote as a picture to share.

**Look after your own copies.** Paper, ebook or audiobook, a wish list of books you want to get, and who you lent each book to, with a reminder when it has been away too long.

**Read by day and by night.** Light and dark mode, following the phone.

### Install it

1. Open [Releases](https://github.com/franium/readium/releases) on your Android phone and download the latest `.apk` file.
2. Open it. Android may ask you to allow installing apps from your browser or file manager: allow it for that app only.
3. Open Readium and add your first book. To move from another phone, restore a copy from Google Drive or from a file.

Readium needs Android 7 or later and a phone with a 64-bit ARM processor, as nearly all current ones have. It is not on Google Play yet.

### For developers

#### Run it locally

You need Node 24, pnpm 12, JDK 17 and the Android SDK, with a device or emulator connected.

```bash
pnpm install
pnpm android
```

The first build compiles native code and can take a long time. After that, `pnpm start` is enough unless a native dependency changes. Expo Go does not work, because the app uses native modules it does not include.

##### Optional keys

The app runs without any of these. To use them, put them in `.env.local`, which Git ignores.

| Variable | What it enables |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY` | Your own Google Books quota. Without it, search uses the shared one and falls back to Open Library. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Drive backups. Follow the [setup guide](docs/google-drive-setup.md). |

`EXPO_PUBLIC_` values are built into the app and can be read from it. Restrict the API key in Google Cloud, and never put a secret in one of these variables.

#### Check a change

```bash
pnpm test
pnpm typecheck
pnpm lint
```

CI runs the same three checks on every push and pull request. On `main` it also goes through the app in an emulator with [Maestro](https://maestro.dev): the flows are in `.maestro` and, with the app installed on an emulator, run with `maestro test .maestro`.

#### Find your way around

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

#### Release

Pushing a tag such as `v1.2.0` builds a signed Android App Bundle and APK, publishes them to GitHub Releases and, if configured, uploads the bundle to Google Play. The required secrets are described at the top of [android-build.yml](.github/workflows/android-build.yml).

To try a build on a phone, run **Android release bundle** by hand from the Actions tab and choose `apk` (or `both`). The APK is attached to a pre-release and never goes to Google Play.

### License

[MIT](LICENSE). Book data comes from [Google Books](https://books.google.com), [Open Library](https://openlibrary.org) and, if you connect it, [Hardcover](https://hardcover.app).
