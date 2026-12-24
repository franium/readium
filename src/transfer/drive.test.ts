import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createDriveClient, DRIVE_BACKUP_NAME, DriveError, type DriveAuth } from './drive.ts'

type Call = { url: string; method: string; auth: string | null; contentType: string | null; body: string | null }

/** A fake Drive: `routes` answers by "METHOD path" prefix; every request is recorded. */
function fakeDrive(routes: Record<string, (call: Call) => Response>) {
  const calls: Call[] = []
  const fetch = async (input: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const call: Call = {
      url: input,
      method: init.method ?? 'GET',
      auth: headers.get('Authorization'),
      contentType: headers.get('Content-Type'),
      body: typeof init.body === 'string' ? init.body : null,
    }
    calls.push(call)
    const route = Object.keys(routes)
      .filter((route) => {
          const [method, path = ''] = route.split(' ')
        return method === call.method && input.startsWith(path)
      })
      .sort((a, b) => b.length - a.length)[0]
    const answer = route === undefined ? undefined : routes[route]
    if (!answer) throw new Error(`Unexpected ${call.method} ${input}`)
    return answer(call)
  }
  const call = (index: number): Call => {
    const recorded = calls[index]
    if (!recorded) throw new Error(`No request #${index}`)
    return recorded
  }
  return { fetch, calls, call }
}

function auth(tokens: string[] = ['t1']): DriveAuth & { invalidated: string[] } {
  const invalidated: string[] = []
  let index = 0
  return {
    invalidated,
    accessToken: async () => tokens[Math.min(index, tokens.length - 1)] ?? '',
    invalidate: async (token) => {
      invalidated.push(token)
      index += 1
    },
  }
}

const LIST = 'GET https://www.googleapis.com/drive/v3/files'
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const noFile = () => json({ files: [] })
const oneFile = () => json({ files: [{ id: 'f1', modifiedTime: '2026-12-01T10:00:00.000Z' }] })

describe('Drive backup client', () => {
  it('lists only the backup file in the app data folder', async () => {
    const drive = fakeDrive({ [LIST]: noFile })
    await createDriveClient(auth(), drive.fetch).find()
    const url = new URL(drive.call(0).url)
    assert.equal(url.searchParams.get('spaces'), 'appDataFolder')
    assert.equal(url.searchParams.get('q'), `name = '${DRIVE_BACKUP_NAME}' and trashed = false`)
    assert.equal(drive.call(0).auth, 'Bearer t1')
  })

  it('creates the file in the app data folder on the first upload', async () => {
    const drive = fakeDrive({
      [LIST]: noFile,
      'POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart': () =>
        json({ id: 'f1', modifiedTime: '2026-12-09T08:00:00.000Z' }),
    })
    const result = await createDriveClient(auth(), drive.fetch).upload('{"books":[]}')
    const post = drive.call(1)
    assert.match(post.contentType ?? '', /^multipart\/related; boundary=/)
    assert.ok(post.body?.includes(JSON.stringify({ name: DRIVE_BACKUP_NAME, parents: ['appDataFolder'], mimeType: 'application/json' })))
    assert.ok(post.body?.includes('{"books":[]}'))
    assert.deepEqual(result, { modifiedAt: Date.parse('2026-12-09T08:00:00.000Z') })
  })

  it('overwrites the existing file on later uploads', async () => {
    const drive = fakeDrive({
      [LIST]: oneFile,
      'PATCH https://www.googleapis.com/upload/drive/v3/files/f1?uploadType=media': () =>
        json({ id: 'f1', modifiedTime: '2026-12-09T09:00:00.000Z' }),
    })
    await createDriveClient(auth(), drive.fetch).upload('{"v":2}')
    assert.equal(drive.calls.length, 2)
    assert.equal(drive.call(1).body, '{"v":2}')
    assert.equal(drive.call(1).contentType, 'application/json')
  })

  it('downloads the backup text, or null when there is none', async () => {
    const empty = fakeDrive({ [LIST]: noFile })
    assert.equal(await createDriveClient(auth(), empty.fetch).download(), null)

    const full = fakeDrive({
      [LIST]: oneFile,
      'GET https://www.googleapis.com/drive/v3/files/f1?alt=media': () => new Response('{"saved":true}'),
    })
    assert.equal(await createDriveClient(auth(), full.fetch).download(), '{"saved":true}')
  })

  it('reports when the remote backup was last written', async () => {
    const drive = fakeDrive({ [LIST]: oneFile })
    assert.deepEqual(await createDriveClient(auth(), drive.fetch).find(), {
      id: 'f1',
      modifiedAt: Date.parse('2026-12-01T10:00:00.000Z'),
    })
  })

  it('refreshes an expired token once and retries', async () => {
    const drive = fakeDrive({ [LIST]: (call) => (call.auth === 'Bearer stale' ? json({}, 401) : noFile()) })
    const tokens = auth(['stale', 'fresh'])
    assert.equal(await createDriveClient(tokens, drive.fetch).find(), null)
    assert.deepEqual(tokens.invalidated, ['stale'])
    assert.equal(drive.call(1).auth, 'Bearer fresh')
  })

  it('fails with the HTTP status when Drive keeps refusing', async () => {
    const unauthorized = fakeDrive({ [LIST]: () => json({}, 401) })
    await assert.rejects(createDriveClient(auth(['a', 'b']), unauthorized.fetch).find(), (error) => {
      assert.ok(error instanceof DriveError)
      assert.equal(error.status, 401)
      return true
    })
    assert.equal(unauthorized.calls.length, 2)

    const quota = fakeDrive({ [LIST]: () => json({}, 403) })
    await assert.rejects(createDriveClient(auth(), quota.fetch).find(), { name: 'DriveError', status: 403 })
    assert.equal(quota.calls.length, 1)
  })
})

describe('a Drive that never answers', () => {
  it('gives up, so that the next backup can run', async () => {
    const client = createDriveClient(auth(), () => new Promise(() => {}), 5)
    await assert.rejects(client.find(), { name: 'TimeoutError' })
  })
})
