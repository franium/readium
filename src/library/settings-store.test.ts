import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createSettingsStore, goalKey, type SettingsPort } from './settings-store.ts'

function fakePort(initial: Record<string, string> = {}): SettingsPort & { rows: Map<string, string> } {
  const rows = new Map(Object.entries(initial))
  return {
    rows,
    loadAll: async () => Object.fromEntries(rows),
    set: async (key, value) => {
      rows.set(key, value)
    },
    remove: async (key) => {
      rows.delete(key)
    },
  }
}

describe('createSettingsStore', () => {
  it('loads saved settings and keeps one goal per year', async () => {
    const store = createSettingsStore(fakePort({ [goalKey(2025)]: '12' }))
    await store.load()
    assert.equal(store.goal(2025), 12)
    assert.equal(store.goal(2026), null)
  })

  it('saves a goal, notifies listeners and persists it', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    let calls = 0
    store.subscribe(() => {
      calls += 1
    })
    store.setGoal(2026, 24)
    await store.flush()
    assert.equal(store.goal(2026), 24)
    assert.equal(calls, 1)
    assert.equal(port.rows.get(goalKey(2026)), '24')
  })

  it('shows ratings in the search until the reader turns them off, and remembers it', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    assert.equal(store.searchRatings(), true)
    store.setSearchRatings(false)
    await store.flush()
    const reopened = createSettingsStore(port)
    await reopened.load()
    assert.equal(reopened.searchRatings(), false)
    reopened.setSearchRatings(true)
    assert.equal(reopened.searchRatings(), true)
  })

  it('shows the library as covers until the reader prefers the list, and remembers it', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    assert.equal(store.libraryView(), 'grid')
    store.setLibraryView('list')
    await store.flush()
    const reopened = createSettingsStore(port)
    await reopened.load()
    assert.equal(reopened.libraryView(), 'list')
  })

  it('clears a goal', async () => {
    const port = fakePort({ [goalKey(2026)]: '24' })
    const store = createSettingsStore(port)
    await store.load()
    store.setGoal(2026, null)
    await store.flush()
    assert.equal(store.goal(2026), null)
    assert.equal(port.rows.has(goalKey(2026)), false)
  })

  it('rejects invalid goals without saving them', () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    assert.throws(() => store.setGoal(2026, 0), RangeError)
    assert.equal(store.goal(2026), null)
  })

  it('ignores corrupt stored goals', async () => {
    const store = createSettingsStore(fakePort({ [goalKey(2026)]: 'abc' }))
    await store.load()
    assert.equal(store.goal(2026), null)
  })
})

describe('goals in backups', () => {
  it('lists every goal and restores only the years without one', async () => {
    const port = fakePort({ [goalKey(2026)]: '30' })
    const store = createSettingsStore(port)
    await store.load()
    assert.deepEqual(store.goals(), { '2026': 30 })
    assert.equal(store.restoreGoals({ '2025': 12, '2026': 24 }), 1)
    assert.equal(store.goal(2025), 12)
    assert.equal(store.goal(2026), 30)
    await store.flush()
    assert.equal(port.rows.get(goalKey(2025)), '12')
  })

  it('reports failed writes and re-saves on retry', async () => {
    const port = fakePort()
    let failing = true
    const errors: unknown[] = []
    const store = createSettingsStore(
      {
        ...port,
        set: async (key, value) => {
          if (failing) throw new Error('nope')
          await port.set(key, value)
        },
      },
      (error) => errors.push(error),
    )
    store.setGoal(2026, 10)
    await store.flush()
    assert.equal(errors.length, 1)
    failing = false
    await store.resaveAll()
    assert.equal(port.rows.get(goalKey(2026)), '10')
  })

  it('stores, reads and clears plain text settings', async () => {
    const port = fakePort({ 'drive:account': 'old@example.com' })
    const store = createSettingsStore(port)
    await store.load()
    assert.equal(store.text('drive:account'), 'old@example.com')
    store.setText('drive:account', 'new@example.com')
    assert.equal(store.text('drive:account'), 'new@example.com')
    store.clear('drive:account')
    assert.equal(store.text('drive:account'), null)
    await store.flush()
    assert.equal(port.rows.has('drive:account'), false)
  })

  it('keeps timestamps and goals working next to text settings', async () => {
    const store = createSettingsStore(fakePort())
    store.setText('drive:account', 'me@example.com')
    store.setTime('backup:lastExportAt', 5)
    store.setGoal(2026, 3)
    assert.equal(store.time('backup:lastExportAt'), 5)
    assert.equal(store.goal(2026), 3)
    assert.deepEqual(store.goals(), { '2026': 3 })
  })

  it('follows the system appearance until the user picks one, and remembers the choice', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    await store.load()
    assert.equal(store.appearance(), 'auto')
    store.setAppearance('dark')
    assert.equal(store.appearance(), 'dark')
    await store.flush()
    const reopened = createSettingsStore(port)
    await reopened.load()
    assert.equal(reopened.appearance(), 'dark')
    reopened.setAppearance('auto')
    assert.equal(reopened.appearance(), 'auto')
  })

  it('treats an unknown stored appearance as following the system', async () => {
    const store = createSettingsStore(fakePort({ appearance: 'sepia' }))
    await store.load()
    assert.equal(store.appearance(), 'auto')
  })

  it('keeps the reader name trimmed, and forgets it when left blank', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    assert.equal(store.readerName(), null)
    store.setReaderName('  Ana  ')
    assert.equal(store.readerName(), 'Ana')
    store.setReaderName('   ')
    assert.equal(store.readerName(), null)
    await store.flush()
    assert.equal(port.rows.size, 0)
  })

  it('restores only the parts of a profile the reader has not set', () => {
    const store = createSettingsStore(fakePort())
    store.setReaderName('Ana')
    assert.equal(store.restoreProfile({ name: 'Eva', photo: 'aGVsbG8=' }), true)
    assert.deepEqual(store.profile(), { name: 'Ana', photo: 'aGVsbG8=' })
    assert.equal(store.restoreProfile({ name: 'Eva', photo: 'b3Ryb3M=' }), false)
    store.setReaderPhoto(null)
    assert.deepEqual(store.profile(), { name: 'Ana' })
  })
})

describe('days read', () => {
  it('marks and unmarks a day, and keeps it after a restart', async () => {
    const port = fakePort()
    const store = createSettingsStore(port)
    store.setDayRead('2026-12-17', true)
    store.setDayRead('2026-12-16', true)
    store.setDayRead('2026-12-16', false)
    await store.flush()
    const reopened = createSettingsStore(port)
    await reopened.load()
    assert.deepEqual(reopened.readDays(), ['2026-12-17'])
  })

  it('adds the days of a backup to the ones here', () => {
    const store = createSettingsStore(fakePort())
    store.setDayRead('2026-12-17', true)
    assert.equal(store.restoreReadDays(['2026-12-15', '2026-12-17']), 1)
    assert.deepEqual(store.readDays(), ['2026-12-15', '2026-12-17'])
  })
})

describe('daily goals', () => {
  it('keeps each on its own, and a backup only brings the ones not set', () => {
    const store = createSettingsStore(fakePort())
    assert.deepEqual(store.habits(), {})
    store.setHabit('pages', 20)
    assert.equal(store.restoreHabits({ pages: 50, streak: 30 }), 1)
    assert.deepEqual(store.habits(), { streak: 30, pages: 20 })
    store.setHabit('pages', null)
    assert.deepEqual(store.habits(), { streak: 30 })
    assert.throws(() => store.setHabit('streak', 1), RangeError)
  })
})
