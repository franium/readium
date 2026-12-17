Superseded on 2026-12-17: removed at the user's request. Hardcover is only used for community ratings (see editorial-identity.md, L22).

Objective: a button that adds to Readium the books Readest syncs to Hardcover (reading and read) that Readium does not have yet.
Branch: feat/hardcover-import · Delivery: ask-on-risk · Test runner: `pnpm test` (node --test), plus `pnpm typecheck` and `pnpm lint`.

## Specs

- S1 — "tendriamos que tener un boton para añadir directamente los libros de Readest si es que no se añaden ya": a button in "Importar y exportar" (Hardcover section) adds Hardcover books with status Currently Reading (2) → "Leyendo" and Read (3) → "Leídos". Want to Read (1) is not imported: Readest never sets it.
- S2 — Only adds: a book Readium already has (same id, same ISBN, or same title and first author via `findDuplicate`) is skipped and never modified.
- S3 — Imported data: title, credited authors, cover, year, pages, description, ISBN-13; reading books keep their start date and current page; read books keep their finish date (read's `finished_at`, else `last_read_date`); rating rounded to Readium's whole stars (assumption: Hardcover allows halves).
- S6 — (L5) The button opens a list of the Hardcover books Readium does not have, most recently updated first, each with a checkbox; only the checked books are imported.
- S4 — Runs only when tapped; read-only on Hardcover; needs the library permission (reconnect otherwise). Reports how many books were added and how many were already there.
- S5 — Known limit, accepted by the user earlier: Hardcover does not record which books came from Readest, so its whole read history is imported.

## Tasks

- T1 — S2, S3 — inline — pure mapping `fromHardcoverLibrary` + `onlyNewBooks` (also dedupes Hardcover's duplicate records) + client `fetchHardcoverLibrary`; RED→GREEN — done
- T2 — S1, S4 — inline — "Importar libros de Hardcover" button (only with the library permission), report, error texts — done
- T4 — S6 — inline — `src/app/hardcover-import.tsx` picker (nothing preselected, recent first by `updated_at`), transfer button "Elegir libros de Readest" — done
- T3 — S1–S6 — inline — on device: user imported their Hardcover books (picker now empty) — done

## Log

- L1 (2026-12-14) — "Podemos añadir tambien los libros que hemos leido en Readest?" → explained Readest sets status 3 at 100 % and that Hardcover cannot tell Readest books apart; proposed automatic move of existing books + manual import button. User weighed Hardcover vs Readium: "Sigamos mejor con Readium". Then: "Si. Y tendriamos que tener un boton para añadir directamente los libros de Readest si es que no se añaden ya" (also agreeing to an on-device quality pass next).
- L2 — Risk: item 1 (writes many books into the stored library). Independent verifier required.
- L3 — 214/214 tests, typecheck and lint clean. Shared helpers (`graphql`, `hardcoverUserId`, `creditedAuthors`) now exported from hardcover-progress.ts instead of duplicated. On-device dry run blocked: phone locked (PIN).
- L4 — Verifier: PASS, no blockers (all query fields exist; merge can never update a saved book). Fixed advisories: duplicate Hardcover records inflated the "ya estaban" count; rating sent as text. Left: today's date maps to noon (tiny future window), timestamps cut to UTC day.
- L5 (2026-12-14) — Dry run on device: 22 Hardcover books, 21 new. User: "Pero yo queria importarlos de Readest". Verified Readest has no library export or public API (only annotations export; KOReader sync keys by file hash). Proposed a selection list of Hardcover books, most recent first, with checkboxes; user: "Si".
- L6 — Picker verified on device: 21 books listed with covers, shelf and stars; checking one shows "Importar 1 libro" (unchecked again, nothing imported). 215 tests, typecheck, lint clean.
- L7 (2026-12-14) — User: "Por que aparecen todos en ingles?" → titles came from the Hardcover work (often the original); now the edition title (read edition, then library edition, then work). Verified on device: "Tiempo de odio", "Danza de dragones", "La sexta trampa". 216 tests.
- L8 (2026-12-14) — User: "Podriamos poner un filtro por año? y un boton de anadir todos?" → year chips (finish, else start, else added year; shown on each row) and "Marcar todos (N)" over the visible books, still confirmed with "Importar N libros". Verified on device: 2026 shows 3 books. 218 tests.
- L9 (2026-12-14) — User: "Me referia a año en el que lo he leido". Checked real data: of ~20 read books only 4 have a read date in Hardcover (finished_at / last_read_date / first_read_date); none of first_started_reading_date. Year is now the finish year only (reading books: current year); the rest go under "Sin fecha"; rows say "Leído en 2018" / "Leído sin fecha". Verified on device. 219 tests.
- L10 (2026-12-14) — User: "Pon una opcion paar importar todos" → "Importar todos (N)" imports every visible book (respects the year filter) in one tap; "Marcar todos" kept for picking. Verified on device (not tapped). 219 tests.
