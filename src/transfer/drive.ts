import { isSameDay } from '../library/book.ts'
import { withTimeout } from '../search/timeout.ts'

/**
 * Google Drive transport for the backup files, one for each of the last days with changes. They live in the app data folder:
 * private to Readium, invisible in the user's Drive, and needs only the non-sensitive
 * `drive.appdata` scope. Format and merging stay in `backup.ts`.
 */

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const DRIVE_BACKUP_NAME = 'readium-backup.json'

/** Copies kept, the current one included: a mistake noticed days later can still be undone. */
export const DRIVE_VERSIONS = 5

/** For each request to Drive. A library with its own covers takes a while to go up on a slow network. */
const TIMEOUT_MS = 60_000

const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'

/** Access token source; `invalidate` drops a token Drive rejected so the next one is fresh. */
export type DriveAuth = {
  accessToken: () => Promise<string>
  invalidate: (token: string) => Promise<void>
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** `books`: how many it has; null in those of older versions of Readium. */
export type RemoteBackup = { id: string; modifiedAt: number; books: number | null }

export type UploadOptions = {
  books: number
  now: number
  /** Leaves the copy of today as it is, and adds another. */
  apart?: boolean
}

export class DriveError extends Error {
  override name = 'DriveError'
  readonly status: number
  constructor(status: number) {
    super(`Google Drive answered ${status}`)
    this.status = status
  }
}

export function createDriveClient(auth: DriveAuth, fetchImpl: Fetch = fetch, timeoutMs = TIMEOUT_MS) {
  /** Authorized request and its body, within the time limit; one retry with a fresh token after a 401. */
  const request = <T>(url: string, read: (response: Response) => Promise<T>, init: RequestInit = {}): Promise<T> =>
    withTimeout(timeoutMs, async (signal) => read(await authorized(url, { ...init, signal })))

  async function authorized(url: string, init: RequestInit): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      const token = await auth.accessToken()
      const headers = new Headers(init.headers)
      headers.set('Authorization', `Bearer ${token}`)
      const response = await fetchImpl(url, { ...init, headers })
      if (response.ok) return response
      if (response.status === 401 && attempt === 0) {
        await auth.invalidate(token)
        continue
      }
      throw new DriveError(response.status)
    }
  }

  /** The copies on Drive, the latest first. */
  async function list(): Promise<RemoteBackup[]> {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${DRIVE_BACKUP_NAME}' and trashed = false`,
      fields: 'files(id, modifiedTime, appProperties)',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
    })
    const { files } = (await request(`${FILES}?${params}`, (response) => response.json())) as {
      files?: { id: string; modifiedTime: string; appProperties?: { books?: string } }[]
    }
    return (files ?? []).map(({ id, modifiedTime, appProperties }) => {
      const books = Number(appProperties?.books ?? NaN)
      return { id, modifiedAt: Date.parse(modifiedTime), books: Number.isInteger(books) ? books : null }
    })
  }

  const find = async (): Promise<RemoteBackup | null> => (await list())[0] ?? null

  return {
    list,
    find,

    /** The text of a copy, or of the latest; null when this account has none yet. */
    async download(id?: string): Promise<string | null> {
      const chosen = id ?? (await find())?.id
      if (!chosen) return null
      return request(`${FILES}/${chosen}?alt=media`, (response) => response.text())
    },

    /** Writes the copy of today, over the one already made today if there is one, and drops the oldest. */
    async upload(text: string, { books, now, apart = false }: UploadOptions): Promise<{ modifiedAt: number }> {
      const versions = await list()
      const latest = versions[0]
      const today = latest && !apart && isSameDay(latest.modifiedAt, now) ? latest : null
      const about = { appProperties: { books: String(books) } }
      const metadata = today ? about : { name: DRIVE_BACKUP_NAME, parents: ['appDataFolder'], mimeType: 'application/json', ...about }
      const boundary = `readium-${Math.random().toString(36).slice(2)}`
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify(metadata),
        `--${boundary}`,
        'Content-Type: application/json',
        '',
        text,
        `--${boundary}--`,
        '',
      ].join('\r\n')
      const { modifiedTime } = await request(
        `${UPLOAD}${today ? `/${today.id}` : ''}?uploadType=multipart&fields=modifiedTime`,
        (response) => response.json() as Promise<{ modifiedTime: string }>,
        { method: today ? 'PATCH' : 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body },
      )
      if (!today) {
        for (const { id } of versions.slice(DRIVE_VERSIONS - 1)) {
          // The new copy is already safe: an old one left behind goes the next time.
          await request(`${FILES}/${id}`, async () => undefined, { method: 'DELETE' }).catch(() => undefined)
        }
      }
      return { modifiedAt: Date.parse(modifiedTime) }
    },
  }
}

export type DriveClient = ReturnType<typeof createDriveClient>
