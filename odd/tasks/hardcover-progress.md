Superseded on 2026-12-17: removed at the user's request. Hardcover is only used for community ratings (see editorial-identity.md, L22).

Objective: bring reading progress from Hardcover (where Readest pushes it) into Readium, read-only.
Branch: feat/hardcover-progress · Delivery: ask-on-risk · Test runner: `pnpm test` (node --test), plus `pnpm typecheck` and `pnpm lint`.

## Specs

- S1 — "Podemos integrar tambien Readest?" → "El progreso de lectura": Readest has no public API; its progress reaches Readium through Hardcover (Readest auto-sync writes `progress_pages` on the active `user_book_reads`).
- S2 — Agreed rule ("Dale" to the recommendation): only books already in Readium's "Leyendo" shelf are updated; books missing from Readium are never added. Matching is by ISBN against any edition of the Hardcover book, and, when no ISBN matches, by normalized title and author (L6: "Si").
- S3 — Progress never goes backwards: Readium's current page changes only when Hardcover's is ahead. Pages are scaled when the Hardcover edition and the Readium book have different page counts, and clamped to Readium's page count.
- S4 — Read-only: Readium never writes to Hardcover. New scopes `read:library` and `read:me:content` (user id, no email), added to the registered app by the user; a session without them keeps ratings working and asks to reconnect for progress.
- S5 — Sync runs when the app opens or returns to the foreground while Hardcover is connected, at most once every 5 minutes; failures are silent and never touch the library.

## Tasks

- T1 — S2, S3 — inline — title+author fallback done (RED→GREEN, 69d7d3d) — pure planner `planProgressUpdates` + tests — done (RED→GREEN, c69ea82)
- T2 — S1, S4 — inline — Hardcover reading-progress client (me → user_books status 2 by ISBN) + tests; scopes in auth; granted scope kept in the session — done (RED→GREEN, 4cf45fd)
- T3 — S4, S5 — inline — `HardcoverProgressSync` in the root layout; reconnect hint in the transfer screen; PRIVACY.md and PRODUCT.md — done (ba26a9b, 1915f18)
- T4 — S1–S5 — inline — on device after the user adds the scopes and reconnects — done (on device 2026-12-14)

## Log

- L1 (2026-12-14) — "Podemos integrar tambien Readest?" → verified Readest has no public API but syncs progress to Hardcover. User: "El progreso de lectura". Recommended updating only existing books, never backwards, read-only. User: "Dale".
- L2 — Evidence: Hardcover capabilities.json: `read:library` = "Your library and reading progress"; Readest requests `read:me:content` to read `me { id }` and filters `user_books` by `user_id`; UserBooks docs: status_id 2 = Currently Reading.
- L3 — Risk: item 1 (changes stored reading progress automatically) and item 2 (new OAuth scopes). Independent verifier required.
- L4 — 199/199 tests, typecheck and lint clean. PRIVACY.md lacked Hardcover since the ratings feature (already on main): fixed here for ratings and progress; Hardcover's privacy policy has no stable public URL (404s), FAQ linked instead. Advisory for the user: Hardcover's API docs say a commercial product or public website may not use data owned by users. Independent verifier launched. Device test needs the user to add `read:library` and `read:me:content` to the registered Hardcover app and reconnect; JS-only change, no rebuild.
- L5 — Verifier: S1–S5 PASS, no blockers. Fixed advisories 1 (assume requested scopes when the token response omits `scope`), 2 (no revoke when the refresh token is reused), 3 (save waits for an in-flight refresh), 4 (round fractional pages) with RED→GREEN tests; 201/201, typecheck and lint clean. Remaining for T4 on device: live query shape and real token `scope`.
- L6 (2026-12-14) — On device: Readest linked "La Carretera" to a single-edition duplicate Hardcover book (ISBN 9789563163780, page 171/240, status 2) while Readium holds the Random House edition (9788439724926): no ISBN match. Proposed title+author fallback; user: "Si".
- L7 — On device: reconnect showed the four scopes on Hardcover's consent screen; after the title fallback, "La carretera" moved from page 0 to "Página 150 de 211 · 71 %" (171/240 scaled) with the snackbar "Progreso de lectura actualizado desde Hardcover." 205/205 tests. Focused verifier launched on 69d7d3d.
- L8 — Focused verifier on 69d7d3d: PASS, no blockers (Hermes already runs \p{Diacritic} regexes elsewhere; `_in: []` is false in Hasura). Fixed advisory 1: two series volumes ("Harry Potter: La piedra…" / "…: La cámara…") matched after cutting both subtitles; titles now match only when equal or when one side alone drops its subtitle. RED→GREEN; 206/206.
