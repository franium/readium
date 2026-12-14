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

- Search books online (Google Books API, no key).
- Save books to a personal library.
- Three shelves: Reading ("Leyendo"), Want to read ("Por leer"), Read ("Leídos").
- Rate books 1 to 5.
- Tabs: Inicio, Buscar, Mis libros.
- Local-only storage; no account or sync. Optional automatic backup to the user's own Google Drive app data folder (restore merges, never deletes). Optional read-only Hardcover connection: community ratings, and reading progress for books already on the reading shelf (moves forward only; this is how Readest progress arrives), plus an on-demand import where the user picks which of its Reading and Read books to add (Hardcover cannot tell which came from Readest); saved books are never touched. Import EPUB files' own metadata into "Por leer" (the file is not copied), for books in Readest that never reached Hardcover. Two-way sync is out of scope until there is a real multi-device need.

## Brand Commitments

- Name: Readium.
- Android 16 design language (Material 3 Expressive) with blue colors and Android 16 motion, as requested by the user.
- Sibling reference for the design-system approach: `../nutripets-mobile` (own M3 tokens and motion springs, not a component library).
- UI copy in Spanish (the user's language).

## Evidence on Hand

No real content beyond what search returns. No testimonials, stats or claims to show; do not invent any.

## Product Principles

1. Speed is the feature: never block the user's own data on the network.
2. Your shelf, not a social network.
3. Native Android behavior over custom inventions.
