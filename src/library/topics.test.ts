import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { topicsFromSubjects, type Topic } from './topics.ts'

/** Subjects as Open Library returned them in December 2026. */
const SUBJECTS = JSON.parse(readFileSync(new URL('./topics.fixture.json', import.meta.url), 'utf8')) as Record<string, string[]>

const EXPECTED: Record<string, Topic[]> = {
  'El imperio final': ['fantasy'],
  Dune: ['scifi'],
  'El nombre del viento': ['fantasy'],
  // One stray "Fantasy" among 45 subjects is not enough to say so.
  'Cien años de soledad': [],
  'El problema de los tres cuerpos': ['scifi'],
  'Hábitos atómicos': ['psychology'],
  It: ['horror', 'thriller'],
  'Orgullo y prejuicio': ['romance'],
  Sapiens: ['history', 'science'],
  Persépolis: ['comics', 'memoir'],
  'Harry Potter y la piedra filosofal': ['fantasy', 'juvenile'],
  'El guardián invisible': ['mystery'],
  'Veinte poemas de amor y una canción desesperada': ['poetry'],
  Open: ['memoir', 'sport'],
  'Asesinato en el Orient Express': ['mystery'],
  '1984': ['scifi'],
}

describe('topicsFromSubjects', () => {
  for (const [title, topics] of Object.entries(EXPECTED)) {
    it(`reads ${title}`, () => assert.deepEqual(topicsFromSubjects(SUBJECTS[title] ?? []), topics))
  }

  it('says nothing without clear subjects', () => {
    assert.deepEqual(topicsFromSubjects([]), [])
    assert.deepEqual(topicsFromSubjects(['Romance literature', 'Romance languages', 'Fiction', 'nyt:fantasy=1']), [])
  })
})
