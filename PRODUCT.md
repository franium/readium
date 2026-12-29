# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Stack

Expo (SDK 58) + React Native + TypeScript, Expo Router. Chosen by the user over Angular + NativeScript after comparing both. Builds through Expo / EAS; `android/` and `ios/` are generated, never hand-edited.

## Users

The owner, a heavy reader who uses Goodreads today and is frustrated by how slow it is. The job: keep a personal shelf of books, mark what they are reading, want to read and have read, and rate what they finished, without waiting on the app.

## Product Purpose

A personal book tracker that feels instant. Success means every action on your own library (open, rate, move between shelves) answers immediately, and finding a new book takes one short search.

## Positioning

Local-first: the library lives on the phone (SQLite), so nothing the user owns waits on a network round trip. Only search goes online. No social feed, no recommendations engine, no ads.

## Operating Context

One-handed phone use, often right after finishing or starting a book. Short sessions: search a title, add it, or update its shelf and rating.

## Capabilities and Constraints

- Search books online (Google Books, then Open Library); those that match by an author already in the library come first.
- Save books to a personal library, correct their details (cover included), or add by hand one that no catalogue has.
- Three shelves: Reading ("Leyendo"), Want to read ("Por leer"), Read ("Leídos").
- Rate books 1 to 5.
- Series and topics, found on their own in Open Library, named in Spanish when Wikidata knows how, and corrected by hand (the volume number in one tap, the order of a series by dragging); the next volume of a saga is suggested on Inicio.
- Books left unfinished (Dejados), with the page reached.
- The volumes still missing from a series, on its page, from Hardcover when it is connected, else from Open Library.
- Masterpieces: a mark for the few books above their five stars, with a gold crown on the cover and a page of their own in Perfil. The scale stays at five, so averages and other readers' ratings still compare.
- Challenges for the year, three at most (finish a series, books that waited over a year, new authors, a topic, long books): proposed from the library and counted on their own from the books finished. In December they can be set for the next year. Unmet ones leave with their year, without a reproach. No points, levels or badges.
- Reading days and streak: a day is marked by hand, by noting a page further on or by finishing a book. A short line on 3, 7, 14, 30, 50, 100... days; never a reproach when it breaks. A dialog celebrates those from 7 on, a longest streak, a day of twice the usual pages and a record of pages: once a day at most, only for what is read today, and off from Perfil.
- Optional daily reminder, local to the phone, only on days not marked yet. It stops after two weeks without opening Readium.
- "¿Qué leo ahora?": one waiting book at a time, by lot, by topic, length or format; only those at home, and never skipping a volume. It opens from Por leer, and from Inicio while no book is being read.
- Reading sessions timed by hand, on a full-screen clock with a pause, with the app closed too, where a silent notification leads back to it: the pages an hour of a book and the time left. Past three hours the clock was most likely forgotten, and the minutes are asked. Each book lists its sessions, to correct or delete them, and the statistics add them up.
- Quotes of each book, with their page, apart from the private review; each can be shared as a picture or as text.
- The next book to read, chosen on its page; else the oldest waiting.
- Each copy's format (paper, ebook, audiobook) and to whom it is lent, with the list of books lent in Perfil.
- Statistics over the years: books and pages a year, topics, authors, formats, pace.
- The library search also looks in notes, quotes, series and loans, and says where it found the book.
- Every quote together, searchable, from Perfil.
- When the book in hand will be finished, at the pace of the last two weeks.
- Home screen widget: the book in hand, its page, the streak while it holds and the week, as on Inicio. A tap marks a day as read, or takes the mark back, without opening Readium; another button notes the page. Its colours can come from the cover (Perfil, off by default).
- Summary of a year, from Inicio and the history, with every day of it shaded by how much was read; it can be shared as a picture.
- Collections: named groups of books that cut across shelves; a book can be in several.
- Optional profile: a name and a photo, kept on the phone and in the user's own backups.
- Tabs: Inicio, Buscar (new books, online), Biblioteca, Grupos (series and collections). Perfil (all-time reading, yearly goal, reading history, habits and challenges, and every setting) opens from the reader's picture on Inicio. The "+" on Biblioteca opens Buscar ready to type.
- Theme: follows the system, or fixed to light or dark in Perfil.
- Local-only storage; no account or sync. Optional automatic backup to the user's own Google Drive app data folder: a copy for each of the last five days with changes, to choose from (restore merges, never deletes). Optional Hardcover connection, only for catalogue data (community ratings, and the volumes missing from a series, before Open Library): Readium does not read the user's Hardcover library or progress. Two-way sync is out of scope until there is a real multi-device need.

## Brand Commitments

- Name: Readium.
- Identity: "Editorial Contemporánea", a premium literary diary rather than a productivity dashboard. Replaces the earlier blue Material 3 Expressive look (user decision, 2026-12-17); Material 3 roles, components and motion stay underneath.
- Logotype: `readium.` in lowercase Crimson Pro, with a terracotta period. The only other uses of terracotta are the reader's own stars and the reading streak.
- Colors: "Paper & Ink" (light) and "Midnight Library" (dark), in `src/ui/palette.ts`.
- Type: Crimson Pro for titles and figures; Commissioner for text and controls. Figures use tabular numerals, which Commissioner does not have.
- Sibling reference for the design-system approach: `../nutripets-mobile` (own M3 tokens and motion springs, not a component library).
- UI copy in Spanish (the user's language).

## Evidence on Hand

No real content beyond what search returns. No testimonials, stats or claims to show; do not invent any.

## Product Principles

1. Speed is the feature: never block the user's own data on the network.
2. Your shelf, not a social network.
3. Native Android behavior over custom inventions.
