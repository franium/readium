# Readium editorial identity

Objective: replace the blue Material 3 Expressive look with the "Editorial Contemporánea" identity (phase 1 of the user's proposal).
Branch: `main` (user preference, ask before committing) · Runner: `pnpm test`, `pnpm typecheck`, `npx expo lint`, device captures via adb.

## Specs

- S1 — Colours. "Light Theme — Paper & Ink": Background `#F6F3EC`, Surface `#E9E3D8`, Primary `#315345`, Text `#292B27`, Secondary text `#77766E`, Ochre `#B88B62`, Terracotta `#A96855`. "Dark Theme — Midnight Library": Background `#151B18`, Surface `#202A24`, Primary `#A8C6AE`, Text `#EAE6DC`, Secondary text `#A9ADA6`, Ochre `#C5A77D`, Terracotta `#CE927D`. Agreed correction: light secondary text is darkened to reach 4.5:1; ochre never carries text.
- S2 — Type. "Playfair Display: titulares, títulos destacados y elementos editoriales"; "Manrope: textos funcionales, navegación, botones y estadísticas". Playfair only at large sizes.
- S3 — "Logotipo en minúsculas: `readium.`"
- S4 — "Permitir seleccionar tema claro, oscuro o automático según el sistema."
- S5 — Three tabs: Inicio, Biblioteca, Perfil. No Explorar or Actividad. Search is a full screen with Back and the keyboard ready, opened from a magnifier on Inicio and a "+" on Biblioteca. Perfil holds all-time figures, the goal, and the former Ajustes.
- S6 — App icon, splash and native calendar follow the new colours.
- S7 — Inicio, agreed order: wordmark and settings; one Playfair greeting with the reader's own data; current book with its page as plain text, "Anotar página" and "Lo terminé" (no slider: it stays on the book page); "Tu <mes>" with books, pages and average of the month (see L14); "Por leer" as a row of covers (hidden when empty); "Tu 2026"; "Últimos leídos". No search entry (it is a tab).
- S8 — Perfil: reader (initial, optional local name, "Tu biblioteca, desde …"), all-time figures (books, pages, five-star books standing in for favourites), one card for the yearly goal, then hairline rows: "Mi lectura" (history → Leídos, Hardcover), "Apariencia", "Datos y privacidad" (copies, Goodreads, privacy, about). Backup, Goodreads and Hardcover each have their own page.
- S8, left out because nothing in Readium backs them: sign out, notifications, language, reading preferences, personal collections, a photo, terms of use, and the five-tab bar (S5 stands).
- S9 — Collections: named groups across shelves, one book in several; created from Biblioteca, Perfil or a book; grid of covers inside. Kept in the settings store as `collection:<id>` records, so no schema change.
- S10 — Profile photo: "el usuario pueda poner su foto de perfil aunque se guarde en local y en la copia de seguridad". 384px JPEG in the settings store; backups carry photo, name and collections as optional fields of v2. A restore fills only what is missing and never deletes.
- S11 — App icon: the "r." of the wordmark (Playfair Display Bold, cream, terracotta #CE927D period on forest green) replaces the open book in the launcher, themed icon, splash and favicon.
- S12 — Series: "unificar series de forma automatica". Taken from the title (Goodreads) or Open Library, grouped by name, renamed or corrected by hand. Inicio suggests the next volume of sagas read in the last year ("Sigue la saga"), looked up when it is not in the library.
- S13 — Topics: "clasificar por temas de forma automatica", in a fixed Spanish list of 22; at most two, none when the catalogue is not clear. Filter in Biblioteca.
- S14 — Automatic data never replaces what the reader set, "none" included, and does not touch `updatedAt`. Series, topics and unfinished books travel in backups.
- S15 — Dejados: a fourth shelf (first called Abandonados, which did not fit its tab), reached with "Dejar de leerlo" while reading; keeps the page and can be resumed. Its tab shows only when it has books.

Later phases, not authorized in detail yet: cover grid, "Abandonados" shelf, progress history.

## Tasks

| ID | Specs | Route | Status |
| --- | --- | --- | --- |
| T1 | S1, S2, S3, S5 | inline | done — contrast test for both themes; seen on device, light and dark |
| T2 | S4 | inline | done — RED 2 fail → GREEN; device: switches at once, survives a cold start |
| T3 | S6 | inline | done — icon, splash and calendar seen on device after a rebuild (light theme) |
| T4 | S7 | inline | done — RED → GREEN; seen on device except the "Por leer" row (that shelf is empty there) |
| T5 | S5 (revised) | inline | done — RED → GREEN for the figures; device: search from both buttons, keyboard up, Back returns |
| T6 | S8 | inline | done — RED → GREEN; seen on device, light and dark |
| T7 | S9, S10 | inline | done — seen on the device, except choosing a photo and filling a collection |
| T8 | S11 | inline | done — splash and launcher seen on the device |
| T9 | S12-S15 | inline | done — seen on the device, except "Sigue la saga" (no recent dated volume in the library) |

Commits (2026-12-17, local, not pushed): 39c977a T1-T7 · 718ca3b T8 · 7d99581 T9.

## Log

- L1 (2026-12-17): the user pasted a full UI/UX proposal and asked for an opinion; the reply proposed four phases (1: "Identidad: colores, fuentes, logotipo y selector de tema").
- L2 (2026-12-17): asked to confirm dropping the blue Expressive look and starting phase 1, the user answered: "Si. De hecho por el momento descartemos el tab de Actividad".
- L3 (2026-12-17): decisions: light secondary text `#5A5A52`; ochre tints `secondaryContainer`; terracotta (`accent`) only on the wordmark's period; the native splash follows the phone, not the in-app theme, because it is drawn before any setting loads.
- L4 (2026-12-17): fixed on the way: `ButtonGroup` end segments used radius 9999, so Android shrank their other corners and the selected segment never became a pill.
- L5 (2026-12-17): the user proposed a seven-block Inicio; the reply suggested the order in S7 and asked "¿Lo implemento así?". User: "Si".
- L6 (2026-12-17): "Podriamos poner en vez del icono del engranaje la lupa de buscar y que el tab de buscar fuese Perfil? Asi mantenemos solo 3 tabs abajo y ganamos Perfil (ahora irian los ajustes)". The reply added the "+" on Biblioteca and the reading figures on Perfil; user: "Si".
- L7 (2026-12-17): the user pasted a Perfil brief ("Diseñar una pantalla de perfil elegante y minimalista…": personal profile, reading summary, yearly goal, "Mi experiencia", "Personalización", "Datos y privacidad"; "Evitar demasiadas tarjetas").
- L8 (2026-12-17): "Crea el .env con las exclusiones adecuadas. Vamos ahora por colecciones y estaria bien que el usuario pueda poner su foto de perfil aunque se guarde en local y en la copia de seguridad". The first part was read as the `.gitignore`: `.env` already exists and holds real values.
- L9 (2026-12-17): asked "Le has puesto un logo a la app?"; shown the book and the "r." side by side, the user chose the "r." ("Si").
- L10 (2026-12-17): "Mientras tanto que crees que le falta a la app? Yo de momento creo que le falta poder unificar series de forma automatica y clasificar por temas de forma automatica tambien aunque no se si se podria. Estilo Ciencia ficcion, fantasia, etc". Proposed series with the next volume, topics, and an unfinished state; user: "Vamos con todo si". Live check of 12 books on Open Library: 7 with series, 10 with topics, next volume found for 6 of 6 asked (2 without a proper Spanish title).
- Risk: item 1 (backup format grows). Additive except `shelf: 'dropped'`, which app versions before this one reject.
- L11 (2026-12-17): device check. Open Library answers some ISBNs with empty duplicate works, so the lookup now also asks by title: The Witcher went from 1 to 5 books and A Song of Ice and Fire from 3 to 5. Volume numbers in titles ("Tome 1") make a series. `catalogVersion` replaces `cataloguedAt`, to ask again when the lookup improves.
- L12 (2026-12-17): "Estaria bien poder añadir varios libros a una Serie o categoria seleccionando multiples directamente". Biblioteca: long press or "Seleccionar" ticks books, then `/assign` adds them to a series (optionally numbered in the order ticked), topics or a collection, with undo. Topics are added or removed without replacing the others. 327 tests pass; on the device, selection, the three screens, and saving and undoing a collection were seen.
- L13 (2026-12-17): "Creo que estaria bien ponerle animaciones android 16 como hicimos en nutripets-mobile no?". Ported what was missing: the system page transition with the same react-native-screens patch (the book page keeps its fade for the cover flight), buttons that square while pressed, menus and dialogs that also animate out, and motion for ticks, chips, the selection bar and reordered lists. No test covers motion; seen on the device in still captures only.
- L14 (2026-12-17): "Creo que tieen demasiado protagonismo la barra de progreso del libro actual, no creo que la gente se ponga todo el rato a actualizarlo sobre todo cuando esto no es un lector de libros. Pondria quizas un boton de actualizar progreso o ni eso. Y tambien pondria una card con un resumen del mes". S7 rewritten. Month pages are those of the books finished in it, since no page history is stored.
- L15 (2026-12-17): "Crees que en Biblioteca un listado asi es la mejor opcion para libros? Pregunto." The reply proposed covers by default with a remembered switch to the list, Leyendo always as a list, and the tick over the cover. User: "si".
- L16 (2026-12-17): "Creo que tendriamos que dar la opcion de eliminar de blblioteca con la seleccion multiple". A bin in the selection bar; one book goes with undo only, as on its page, and several ask first and can be undone too.
- L17 (2026-12-17): "Una duda de diseño tendria sentido poner mas color terracota?" The reply proposed it for what is the reader's own, starting with their stars (Hardcover's stay green), and later perhaps a goal met. User: "Si". Changes the L3 decision that kept it to the wordmark.
- L18 (2026-12-17): "Cuando le damos a Terminar un libro creo que estaria bien una animacion y que apareciese un modal en terracota o algo no?". "Lo terminé" (Inicio and the book page) opens a terracotta dialog with the cover, its place in the year, the days it took, the stars, and undo; it replaces both snackbars. Marking a book as read from the shelf selector stays quiet: it is mostly used for old readings.
- L19 (2026-12-17): "No entiendo muy bien la frase del modal. Es tu libro numero 3 de 2026". Now "Ya llevas 3 libros leídos en 2026. Este lo terminaste en 3 días."
- L20 (2026-12-17): "Haz commit de todo y push a main con el usuario de franium". Motion and shared dialog in `b390ab2`; L11–L19 features in the commit that follows it.
- L21 (2026-12-17): "Estaria bien poder poner puntuaciones medias en el modal con las estrellas. Y que fuese deslizable porque solo se puede pulsar las estrellas". Ratings go in half stars from 0.5 to 5, by sliding; a tap still gives whole ones. Same control on the book page. Hardcover halves are no longer rounded on import.
- L22 (2026-12-17): "Quitemos la sincronizacion con HardCover. Que unicamente se utilice para sacar las puntuaciones de los libros como hacemos ahora". Removed the progress sync, the import of books and their two scopes; the sign-in stays because ratings need it. Sessions from before keep the wider permission until the user connects again. Ends the half-star import of L21.
- L23 (2026-12-17): committed and pushed at the user's request: half stars in `f0024d2`, Hardcover only for ratings in the commit that follows it.
