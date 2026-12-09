/**
 * Google Drive transport for the backup file. The file lives in the app data folder:
 * private to Readium, invisible in the user's Drive, and needs only the non-sensitive
 * `drive.appdata` scope. Format and merging stay in `backup.ts`.
 */

export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const DRIVE_BACKUP_NAME = 'readium-backup.json'

const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'

/** Access token source; `invalidate` drops a token Drive rejected so the next one is fresh. */
export type DriveAuth = {
  accessToken: () => Promise<string>
  invalidate: (token: string) => Promise<void>
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

export type RemoteBackup = { id: string; modifiedAt: number }

export class DriveError extends Error {
  override name = 'DriveError'
  readonly status: number
  constructor(status: number) {
    super(`Google Drive answered ${status}`)
    this.status = status
  }
}

export function createDriveClient(auth: DriveAuth, fetchImpl: Fetch = fetch) {
  /** Authorized request; one retry with a fresh token after a 401. */
  async function request(url: string, init: RequestInit = {}): Promise<Response> {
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

  async function find(): Promise<RemoteBackup | null> {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${DRIVE_BACKUP_NAME}' and trashed = false`,
      fields: 'files(id, modifiedTime)',
      orderBy: 'modifiedTime desc',
      pageSize: '1',
    })
    const { files } = (await (await request(`${FILES}?${params}`)).json()) as {
      files?: { id: string; modifiedTime: string }[]
    }
    const file = files?.[0]
    return file ? { id: file.id, modifiedAt: Date.parse(file.modifiedTime) } : null
  }

  return {
    find,

    /** The backup text on Drive, or null when this account has none yet. */
    async download(): Promise<string | null> {
      const file = await find()
      if (!file) return null
      return (await request(`${FILES}/${file.id}?alt=media`)).text()
    },

    /** Writes the backup: creates the file the first time, overwrites it afterwards. */
    async upload(text: string): Promise<{ modifiedAt: number }> {
      const existing = await find()
      let response: Response
      if (existing) {
        response = await request(`${UPLOAD}/${existing.id}?uploadType=media&fields=modifiedTime`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: text,
        })
      } else {
        const boundary = `readium-${Math.random().toString(36).slice(2)}`
        const metadata = JSON.stringify({ name: DRIVE_BACKUP_NAME, parents: ['appDataFolder'], mimeType: 'application/json' })
        const body = [
          `--${boundary}`,
          'Content-Type: application/json; charset=UTF-8',
          '',
          metadata,
          `--${boundary}`,
          'Content-Type: application/json',
          '',
          text,
          `--${boundary}--`,
          '',
        ].join('\r\n')
        response = await request(`${UPLOAD}?uploadType=multipart&fields=modifiedTime`, {
          method: 'POST',
          headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
          body,
        })
      }
      const { modifiedTime } = (await response.json()) as { modifiedTime: string }
      return { modifiedAt: Date.parse(modifiedTime) }
    },
  }
}

export type DriveClient = ReturnType<typeof createDriveClient>
