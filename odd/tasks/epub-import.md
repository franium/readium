Objective: add the unread Readest books by reading the EPUB files they came from (Readest has no export; unopened books never reach Hardcover).
Branch: feat/epub-import (on top of feat/hardcover-import) · Delivery: ask-on-risk · Test runner: `pnpm test`, `pnpm typecheck`, `pnpm lint`.

## Specs

- S1 — "hay muchos mas que tengo en Readest que no he leido y que no estan" → a button in "Importar y exportar" picks one or more EPUB files and adds them to "Por leer".
- S2 — From each file's own metadata (OPF): title, authors (creators that are authors), ISBN, year, description. The file is never copied or kept. Covers and synopses missing are looked up in the background as for Goodreads (`fillDetailsInBackground`).
- S3 — Only adds: books already in Readium (id, ISBN, title + first author) and repeated files are skipped; never modifies a saved book.
- S4 — A file that is not a readable EPUB is skipped and counted in the report; the rest still import. PDFs are out of scope (assumption: their metadata is rarely usable).

## Tasks

- T1 — S2, S4 — inline — `src/transfer/epub.ts` metadata parser + tests (EPUB 2 roles, EPUB 3 refines, entities, ISBN-10/urn, non-EPUB) RED→GREEN — done
- T2 — S1, S3 — inline — `pickFiles` (multiple), "Desde archivos EPUB" section, report, background covers — done
- T3 — S1–S4 — inline — on device — pending

## Log

- L1 (2026-12-14) — "No mejor no. Pero hay muchos mas que tengo en Readest que no he leido y que no estan" → explained Readest only pushes books to Hardcover when progress syncs; proposed importing the EPUB files → "Si por favor".
- L2 — Dependency: fflate (pure JS zip, only the needed entries are inflated). Risk: item 5 (new dependency), item 1 (writes books).
- L3 — 224 tests, typecheck and lint clean.
- L4 — Verifier: 1 blocker fixed (Calibre 0101-01-01 → year 101; now 1400..next year). Advisories fixed: publication date preferred, EPUB 3 main title, ./ / %20 paths and media-type rootfile, metadata capped at 128 KB and non-crossing tag patterns (malformed input no longer quadratic). Left: "Surname, Name" creators without file-as stay as written; whole file loaded in memory per file. 228 tests.
- L5 (2026-12-14) — User: "Perfecto. Ahora repasemos el diseño de la app" → design review next.
- L6 — Design pass from the critique: book screen (shelf first, unbroken date labels), home (undated read count, backup nudge last), Mis libros "Importar" labelled action, read-only empty stars use outline, picker stars as icons. User: "Continua y mergea todo en main".
- L7 (2026-12-17) — Removed at the user's request: "Quitemos la opcion de Desde archivos EPUB". The screen option, `src/transfer/epub.ts`, its tests, `pickFiles` and `fflate` are gone; books already imported stay.
