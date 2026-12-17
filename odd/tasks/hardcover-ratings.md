Objective: add Hardcover as a third community-rating source, for users who connect their Hardcover account via OAuth (PKCE, public client).
Branch: feat/hardcover-ratings · Delivery: ask-on-risk · Test runner: `pnpm test` (node --test), plus `pnpm typecheck` and `pnpm lint`.

## Specs

- S1 — "Hay algun otro servicio que no sea Google Books? Apenas aparecen valoraciones" → Hardcover ratings (`rating`, `ratings_count`) join Google Books and Open Library in `createRatingClient`; the source with more votes wins (existing `pickRating` rule), shown as "… en Hardcover".
- S2 — Only users who connect their own Hardcover account get Hardcover ratings; without a connection the app behaves exactly as before (two sources, same caching).
- S3 — OAuth per Hardcover docs: public mobile client, client_id `ac106459-1b3f-4e68-9070-2d62fc5c40f1`, redirect `readium://oauth/hardcover`, PKCE S256, scopes `read:catalog:search read:catalog:data`, `state` and `iss` (`https://api.hardcover.app`) checked. Refresh tokens rotate on every use: always store the newest, use each once.
- S4 — Tokens live only in the OS keystore (expo-secure-store); never in code, logs or the backup file. Disconnect revokes the token and deletes it.
- S5 — Connect/disconnect UI in `src/app/transfer.tsx`, next to Google Drive. (Assumption: placement chosen by the agent; no settings screen exists.)
- S6 — Lookup by ISBN (edition `isbn_13`/`isbn_10` → book `rating`, `ratings_count`); books without ISBN get no Hardcover rating. Hardcover failures (401, 429, offline) never break the other sources.

## Tasks

- T1 — S1, S2, S6 — inline — Hardcover source in `community-rating.ts` + tests — done (RED→GREEN, 527f477)
- T2 — S3, S4 — inline — `hardcover-auth.ts`, deps (expo-auth-session, expo-crypto, expo-web-browser, expo-secure-store), app.json plugin, `+native-intent.tsx` — done (RED→GREEN session tests, 2a547dc)
- T3 — S2, S5 — inline — wire auth into `useCommunityRating` and the transfer screen — done (506bd86)
- T4 — S1–S6 — inline — rebuild dev client, connect on device, see a Hardcover rating — done (on device 2026-12-14)

## Log

- L1 (2026-12-14) — "Hay algun otro servicio que no sea Google Books? Apenas aparecen valoraciones" → recommended Hardcover via OAuth; user: "Si".
- L2 — User registered the Hardcover app; client_id verified against the token endpoint (`invalid_grant` for it vs `invalid_client` for a fake id).
- L3 — Risk: item 2 (auth, credentials). Independent verifier required after checks.
- L4 — Checks: `pnpm test` 176/176, typecheck and lint clean. RDD assess (base main, committed-only): risk high, review_due high_risk. Independent verifier launched; dev build rebuilding (prebuild + run:android).
- L5 — Verifier: S1–S6 PASS, no blockers. Fixed A1 (sign-out vs in-flight refresh), A2 (rotated token kept in memory if keystore write fails), A4 (access_denied = cancel) in 7a0fc1e with RED→GREEN tests; 178/178. Native review: risk high, user chose "Saltar esta vez" (declined_this_candidate). Dev build reinstalled on the phone; T4 awaits the user's on-device sign-in (also confirms A5: Hardcover sends `iss`).
- L6 — On device (OnePlus DN2103): removed a stale `dev.readium.app` install that also claimed `readium://` (user approved). `readium://transfer` deep link opens directly. Connect Hardcover → login in a custom tab → back on the transfer screen showing "Conectado" (iss check, PKCE exchange and +native-intent confirmed; A5 closed). Book "Dune (Spanish edition)" shows "4,3 · 7.202 valoraciones en Hardcover". Unrelated: Reanimated "Dependencies should only be used on the web" warning; search by ISBN 9780441013593 returns unrelated results (pre-existing search behavior).
