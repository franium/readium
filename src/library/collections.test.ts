import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createCollections, type Collection } from './collections.ts'
import { createSettingsStore, type SettingsPort } from './settings-store.ts'

function setup(rows: Record<string, string> = {}) {
  const port: SettingsPort = {
    loadAll: async () => ({ ...rows }),
    set: async (key, value) => void (rows[key] = value),
    remove: async (key) => void delete rows[key],
  }
  const settings = createSettingsStore(port)
  let now = 100
  const collections = createCollections(settings, () => (now += 1))
  return { rows, settings, collections }
}

const names = (list: readonly Collection[]) => list.map((c) => c.name)

describe('collections', () => {
  it('creates collections, trims the name and lists them by name', () => {
    const { collections } = setup()
    collections.create(' Verano ')
    collections.create('Ángeles', ['b1'])
    assert.deepEqual(names(collections.all()), ['Ángeles', 'Verano'])
    assert.deepEqual(collections.all()[0]?.bookIds, ['b1'])
  })

  it('gives every collection its own id', () => {
    const { collections } = setup()
    assert.notEqual(collections.create('A').id, collections.create('B').id)
  })

  it('rejects blank, long and repeated names, but lets a collection keep its own', () => {
    const { collections } = setup()
    const { id } = collections.create('Café')
    assert.match(collections.nameProblem('  ') ?? '', /nombre/)
    assert.match(collections.nameProblem('x'.repeat(41)) ?? '', /40/)
    assert.match(collections.nameProblem(' cafe') ?? '', /Ya tienes/)
    assert.equal(collections.nameProblem('CAFÉ', id), null)
    assert.throws(() => collections.create('café'), RangeError)
  })

  it('renames, and adds and removes books once each, keeping the order', () => {
    const { collections } = setup()
    const { id, updatedAt } = collections.create('A', ['b1', 'b2'])
    collections.rename(id, 'B')
    collections.changeBooks(id, { add: ['b2', 'b3'], remove: ['b1'] })
    assert.deepEqual(collections.get(id)?.bookIds, ['b2', 'b3'])
    assert.equal(collections.get(id)?.name, 'B')
    assert.ok((collections.get(id)?.updatedAt ?? 0) > updatedAt)
  })

  it('survives a restart, and a removal can be undone', async () => {
    const { rows, settings, collections } = setup()
    const created = collections.create('A', ['b1'])
    await settings.flush()
    const reopened = setup(rows)
    await reopened.settings.load()
    assert.deepEqual(reopened.collections.all(), [created])
    reopened.collections.remove(created.id)
    assert.deepEqual(reopened.collections.all(), [])
    reopened.collections.restore(created)
    assert.deepEqual(reopened.collections.all(), [created])
  })

  it('returns the same list until something changes, and skips unreadable records', async () => {
    const { settings, collections } = setup({ 'collection:x': '{oops', 'collection:y': '{"id":"y"}' })
    await settings.load()
    assert.deepEqual(collections.all(), [])
    collections.create('A')
    assert.equal(collections.all(), collections.all())
  })

  it('merges a backup: adds, replaces only with newer copies, joins same-named ones and never deletes', () => {
    const { collections } = setup()
    const mine = collections.create('Mía', ['b1'])
    const old = { ...mine, name: 'Vieja', updatedAt: mine.updatedAt - 1 }
    const added = { id: 'other', name: 'Nueva', bookIds: ['b9'], createdAt: 1, updatedAt: 1 }
    assert.equal(collections.merge([old, added]), 1)
    assert.deepEqual(names(collections.all()), ['Mía', 'Nueva'])
    assert.equal(collections.merge([{ ...mine, bookIds: ['b1', 'b2'], updatedAt: mine.updatedAt + 1000 }]), 1)
    assert.deepEqual(collections.get(mine.id)?.bookIds, ['b1', 'b2'])
    assert.equal(collections.merge([{ id: 'twin', name: 'mia', bookIds: ['b2', 'b7'], createdAt: 1, updatedAt: 1 }]), 1)
    assert.deepEqual(collections.get(mine.id)?.bookIds, ['b1', 'b2', 'b7'])
    assert.equal(collections.all().length, 2)
    assert.equal(collections.merge(collections.all()), 0)
  })
})
