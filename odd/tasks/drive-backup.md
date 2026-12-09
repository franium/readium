# Google Drive backup

Objective: automatic backup of the library to the user's Google Drive (private app folder), with manual backup and restore from Drive.
Branch: `feat/drive-backup` · Delivery: ask-on-risk · Runner: `pnpm test` (node --test), `pnpm typecheck`, `pnpm lint`.

## Specs

- S1 — Accepted proposal (L1/L2): "copia automática a Drive (subir el JSON cada N días o al cambiar datos, y restaurar desde ahí)". Sync is out of scope ("dejar la sincronización para cuando tengas más de un dispositivo").
- S2 — Drive transport: the existing backup JSON (`serializeBackup`, unchanged format) is stored as one file `readium-backup.json` in the Drive `appDataFolder` (scope `https://www.googleapis.com/auth/drive.appdata`). Upload creates the file the first time and overwrites it afterwards; download returns its text or `null` when there is none. A 401 clears the cached token and retries once.
- S3 — Connect / disconnect: the "Copia de seguridad" section of Importar y exportar offers "Conectar Google Drive"; once connected it shows the account email, the last Drive backup date, "Copiar ahora", "Restaurar desde Drive" and "Desconectar". Cancelling the Google sign-in is not an error.
- S4 — Automatic backup (assumption: trigger and throttle chosen by the agent): when the app goes to the background and the library or goals changed since the last Drive backup, upload, at most once every 6 hours. Never automatically upload an empty library. Failures are silent (retried next time) but the last error is shown in the Drive section.
- S5 — Restore from Drive uses the existing merge (`library.merge` + `restoreGoals`): adds missing books, keeps the newest version of each, deletes nothing. After connecting on a phone with an empty library and a backup on Drive, offer to restore it.
- S6 — A successful Drive backup counts as an export for the backup reminder (`markExported`).
- S7 — Docs: `PRIVACY.md` mentions the optional Drive backup (data goes only to the user's own Drive app folder); setup steps for the Google Cloud OAuth clients (Android client per SHA-1, Drive API enabled) are documented.

## Tasks

| ID | Specs | Route | Status | Evidence |
|----|-------|-------|--------|----------|
| T1 | S2 | inline | pending | |
| T2 | S4, S6 | inline | pending | |
| T3 | S3, S5 (sign-in adapter, native dependency, config plugin) | inline | pending | |
| T4 | S3, S4, S5, S6 (UI + background trigger) | inline | pending | |
| T5 | S7 | inline | pending | |

Route evidence: no writer trigger (units are sequential and share `transfer/`); parent works inline.

## Log

- L1 (2026-12-09) — "Podriamos hacer un apartado de Copia de seguridad con Google Drive o incluso sincronizacion?"
- L2 (2026-12-09) — "Si." (to "¿Arranco con la copia automática a Drive?") · "Mejor ve con Drive".
- L3 — Research: `@react-native-google-signin/google-signin` Original API (free; wraps the deprecated-but-functional legacy Android SDK). Scopes go in `configure({ scopes })`; `getTokens()` returns `accessToken`; Android needs one OAuth client of type Android per SHA-1 (debug, upload key, Play App Signing). Drive docs call `drive.appdata` a non-sensitive scope. Needs a development build (not Expo Go).
