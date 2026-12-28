import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { bookMatch, filterBooks, newBook, type Book } from './book.ts'
import { BOOK_SIZE, CARD_BOX, cardMap, curveBetween, HUB_BOX, linkCurve, shiftInto } from './card-map.ts'
import {
  cardGroups, cardLinks, cardNameProblem, cardText, completeMention, connectionsOf, DEFAULT_KINDS, kindLabel, kindNameProblem, kindsFor, kindUse, mentionParts, mentionsOf, notesOf, noteTokens,
  NO_CARDS, recentCards, removeCard, removeKind, saveCard, saveCardNote, saveCardText, saveKind, searchCards, setFirstMention, typedMention, type BookCards, type CardKind,
} from './cards.ts'
import { createLibraryStore } from './library-store.ts'

const person = DEFAULT_KINDS[0] as CardKind
const colours: CardKind = { id: 'k1', name: 'Colores', shape: 'clover', tiles: true }

const cards = (): BookCards => {
  let all = saveCard(NO_CARDS, { id: 'red', kind: 'k1', name: ' Rojo ', color: '#E5483A' }, colours)
  all = saveCard(all, { id: 'd', kind: 'person', name: 'Darrow', color: '#E5483A' }, person)
  all = saveCard(all, { id: 'e', kind: 'person', name: 'Eo' }, person)
  all = saveCardNote(all, { id: 'n1', text: 'Es un @rojo. Minero', page: 3, card: 'd' })
  all = saveCardNote(all, { id: 'n2', text: 'La mujer de @Darrow', page: null, card: 'e' })
  return saveCardNote(all, { id: 'n3', text: 'Mató a su hermano', page: null, card: null })
}
const book = (id: string, series: string | null, own?: BookCards): Book => ({
  ...newBook({ id, title: id, authors: [], coverUrl: null, publishedYear: null, pageCount: null, description: null }, 'reading', 1),
  ...(series && { series: { name: series, position: null } }),
  ...(own && { cards: own }),
})

describe('kinds of card', () => {
  it('offers those of the series, and none of other books', () => {
    const books = [book('a', 'Amanecer rojo', cards()), book('b', 'Amanecer Rojo'), book('c', 'Dune'), book('d', null)]
    const names = (at: number) => kindsFor(books[at] as Book, books).map(({ name }) => name)
    assert.deepEqual(names(1), ['Personajes', 'Lugares', 'Sucesos', 'Ideas', 'Colores'])
    assert.deepEqual([names(2).length, names(3).length], [4, 4])
  })
  it('groups the cards, and leaves empty kinds out', () => {
    assert.deepEqual(cardGroups(cards()).map((g) => [g.kind.name, g.cards.length]), [['Colores', 1], ['Personajes', 2]])
  })
  it('does not repeat a name', () => {
    assert.ok(kindNameProblem(DEFAULT_KINDS, 'personajes'))
    assert.equal(kindNameProblem(DEFAULT_KINDS, 'Casas'), null)
    assert.equal(kindNameProblem([colours], 'colores', 'k1'), null)
  })
  it('makes one before any card, changes it, and removes it only while empty', () => {
    const alone = saveKind(NO_CARDS, { ...colours, name: ' Colores ' })
    assert.deepEqual(alone, { ...NO_CARDS, kinds: [colours] })
    assert.equal(cardGroups(alone).length, 0)
    assert.equal(saveKind(cards(), { ...colours, name: 'Castas' }).kinds[0]?.name, 'Castas')
    assert.deepEqual(removeKind(alone, 'k1'), NO_CARDS)
    assert.equal(removeKind(cards(), 'k1').kinds.length, 1)
    for (const bad of [{ ...colours, name: 'Personajes' }, { ...colours, id: 'k2' }, { ...colours, name: ' ' }]) assert.throws(() => saveKind(cards(), bad), RangeError)
  })
  it('changes a default one for the whole series', () => {
    const people = { ...person, name: 'Gente' }
    const all = saveKind(cards(), people)
    assert.deepEqual(cardGroups(all).map((g) => g.kind.name), ['Colores', 'Gente'])
    const books = [book('a', 'Amanecer rojo', all), book('b', 'Amanecer rojo'), book('c', null)]
    assert.deepEqual(kindsFor(books[1] as Book, books).map(({ name }) => name), ['Gente', 'Lugares', 'Sucesos', 'Ideas', 'Colores'])
    assert.equal(kindsFor(books[2] as Book, books)[0]?.name, 'Personajes')
    assert.deepEqual(kindUse(books[0] as Book, books, 'person').books.map(({ id }) => id), ['a', 'b'])
  })
  it('leaves the place of a default one to the kind the reader made with its name', () => {
    const own: CardKind = { id: 'k9', name: 'sucesos', shape: 'arch' }
    // Made before Sucesos was a default one, so past what saveKind allows today.
    const mine: BookCards = { kinds: [own], cards: [{ id: 'b', kind: 'k9', name: 'La Boda' }], notes: [] }
    const ids = (cards: BookCards, ...others: Book[]) => {
      const it = book('a', 'Saga', cards)
      return kindsFor(it, [it, ...others]).map(({ id }) => id)
    }
    assert.deepEqual(ids(mine), ['person', 'place', 'idea', 'k9'])
    assert.equal(saveKind(mine, { ...own, shape: 'circle' }).kinds[0]?.shape, 'circle')
    // Another book of the series had already used the default one: neither loses its cards.
    const theirs: BookCards = { kinds: [], cards: [{ id: 'c', kind: 'event', name: 'La Guerra' }], notes: [] }
    assert.deepEqual(ids(theirs, book('b', 'Saga', mine)), ['person', 'place', 'idea', 'k9', 'event'])
    assert.deepEqual(cardGroups(theirs).map(({ kind }) => kind.id), ['event'])
  })
  it('knows which books of the series have it, and if any uses it', () => {
    const books = [book('a', 'Amanecer rojo', cards()), book('b', 'Amanecer rojo', saveKind(NO_CARDS, colours)), book('c', 'Dune', cards())]
    const use = kindUse(books[1] as Book, books, 'k1')
    assert.deepEqual([use.books.map(({ id }) => id), use.used], [['b', 'a'], true])
    assert.equal(kindUse(book('d', null, saveKind(NO_CARDS, colours)), books, 'k1').used, false)
  })
})

describe('mentions', () => {
  it('finds whole names, the longest first, whatever the case', () => {
    const list = [{ id: '1', kind: 'person', name: 'Ana' }, { id: '2', kind: 'person', name: 'Ana Ríos' }]
    const ids = (text: string) => mentionParts(text, list).flatMap(({ card }) => card?.id ?? [])
    assert.deepEqual(ids('@Ana Ríos y @ana, no @Anabel ni Ana'), ['2', '1'])
    assert.equal(mentionParts('@Ana Ríos y @ana', list).map((p) => p.text).join(''), '@Ana Ríos y @ana')
  })
  it('joins cards once each pair', () => {
    const all = saveCardNote(cards(), { id: 'n4', text: 'Quiere a @Eo y a @Darrow', page: null, card: 'd' })
    assert.deepEqual(cardLinks(all).map((l) => [l.from, l.to, l.notes.length]), [['d', 'red', 1], ['e', 'd', 2]])
    assert.deepEqual(mentionsOf(all, 'd').map(({ id }) => id), ['n2'])
  })
  it('cuts a note into words and mentions', () => {
    const list = cards().cards
    assert.deepEqual(noteTokens('Es un @Rojo. Minero', list).map((t) => (t === 'line' ? t : [t.text, t.card?.id, t.space])), [
      ['Es', undefined, true], ['un', undefined, true], ['@Rojo', 'red', false], ['.', undefined, true], ['Minero', undefined, false],
    ])
    assert.deepEqual(noteTokens('Uno\nDos', list)[1], 'line')
    assert.deepEqual(noteTokens('Es un minero de Marte', list, 8).map((t) => (t === 'line' ? t : t.text)), ['Es', 'un…'])
    assert.deepEqual(noteTokens('Con @Darrow siempre', list, 12).map((t) => (t === 'line' ? t : t.text)), ['Con', '@Darrow', '…'])
  })
  it('completes the name being typed', () => {
    assert.deepEqual([typedMention('Hijo de @Da'), typedMention('@'), typedMention('a@b'), typedMention('@Darrow ')], ['Da', '', null, null])
    assert.equal(completeMention('Hijo de @Da', 'Darrow'), 'Hijo de @Darrow ')
  })
})

describe('changing cards', () => {
  it('keeps a colour only where the kind shows it', () => {
    assert.deepEqual(cards().cards.map(({ name, color }) => [name, color]), [['Rojo', '#E5483A'], ['Darrow', undefined], ['Eo', undefined]])
  })
  it('takes a new name to the notes that mention it', () => {
    const all = saveCard(cards(), { id: 'red', kind: 'k1', name: 'Rojos' }, colours)
    assert.equal(all.notes[0]?.text, 'Es un @Rojos. Minero')
  })
  it('refuses a repeated or empty name', () => {
    assert.ok(cardNameProblem(cards(), 'darrow'))
    assert.ok(cardNameProblem(cards(), ' '))
    assert.equal(cardNameProblem(cards(), 'darrow', 'd'), null)
    assert.throws(() => saveCard(cards(), { id: 'x', kind: 'person', name: 'EO' }, person), RangeError)
  })
  it('removes a card with its notes, and keeps the kind', () => {
    const all = removeCard(cards(), 'red')
    assert.deepEqual([all.kinds, all.cards.length, all.notes.length], [[colours], 2, 3])
    assert.equal(removeCard(cards(), 'd').notes.length, 2)
  })
  it('changes the notes of a card from one text', () => {
    let all = saveCardNote(cards(), { id: 'n4', text: 'Muy terco', page: null, card: 'd' })
    assert.equal(cardText(all, 'd'), 'Es un @rojo. Minero\nMuy terco')
    all = saveCardText(all, 'd', 'Muy terco\n\n Es un @Rojo \nNuevo', ['n1', 'n4'])
    assert.deepEqual(notesOf(all, 'd').map(({ id, text, page }) => [id.startsWith('n1') && id !== 'n1' ? 'new' : id, text, page]), [['n4', 'Muy terco', null], ['n1', 'Es un @Rojo', 3], ['new', 'Nuevo', null]])
    assert.equal(all.notes.length, 5)
    // One written elsewhere since then is not lost, and an empty text only takes what it knew.
    assert.deepEqual(notesOf(saveCardText(all, 'd', '', ['n1']), 'd').length, 2)
    assert.throws(() => saveCardText(all, 'd', 'a'.repeat(1001), []), RangeError)
  })
  it('says how a card is joined to others', () => {
    assert.deepEqual(connectionsOf(cards(), 'd').map(({ card, mentioned }) => [card.id, mentioned]), [['red', true], ['e', false]])
  })
  it('keeps where the book first speaks of a card, also when it changes name', () => {
    const all = setFirstMention(cards(), 'd', { unit: 'page', number: 142 })
    const renamed = saveCard(all, { id: 'd', kind: 'person', name: 'Darrow de Lykos' }, person)
    assert.deepEqual(renamed.cards.find(({ id }) => id === 'd')?.first, { unit: 'page', number: 142 })
    assert.equal(setFirstMention(all, 'd', null).cards.find(({ id }) => id === 'd')?.first, undefined)
    assert.throws(() => setFirstMention(all, 'd', { unit: 'chapter', number: 0 }), RangeError)
  })
  it('finds a card by the start of any word of its name', () => {
    const list = ['Aliena de Shiring', 'Richard de Shiring', 'Rey Esteban'].map((name) => ({ id: name, kind: 'person', name }))
    const names = (query: string) => searchCards(list, query).map(({ name }) => name)
    assert.deepEqual(names('shir'), ['Aliena de Shiring', 'Richard de Shiring'])
    assert.deepEqual(names('SHIRING ri'), ['Richard de Shiring'])
    assert.deepEqual([names('').length, names('hiring').length], [3, 0])
  })
  it('puts first the cards of the latest notes, then the newest', () => {
    assert.deepEqual(recentCards(cards()).map(({ id }) => id), ['e', 'd', 'red'])
    const more = saveCard(cards(), { id: 'new', kind: 'person', name: 'Sevro' }, person)
    assert.deepEqual(recentCards(more).map(({ id }) => id), ['e', 'd', 'new', 'red'])
  })
  it('names the kind of one card', () => {
    assert.deepEqual([kindLabel(person), kindLabel({ ...person, name: 'Gente' }), kindLabel(colours)], ['Personaje', 'Gente', 'Colores'])
  })
  it('refuses a broken note', () => {
    for (const bad of [{ text: ' ' }, { page: 0 }, { card: 'nobody' }]) {
      assert.throws(() => saveCardNote(cards(), { id: 'x', text: 'a', page: null, card: null, ...bad }), RangeError)
    }
  })
  it('is saved with the book, can be undone, and an older copy does not lose it', async () => {
    const store = createLibraryStore({ loadAll: async () => [book('a', null)], save: async () => {}, saveMany: async () => {}, remove: async () => {} }, () => 5)
    await store.load()
    const before = store.editCards('a', cards)
    assert.equal(store.get('a')?.cards?.cards.length, 3)
    store.merge([{ ...book('a', null), updatedAt: 9 }], { complete: true })
    assert.equal(store.get('a')?.cards?.cards.length, 3)
    store.editCards('a', () => before)
    assert.deepEqual(store.get('a')?.cards, NO_CARDS)
  })
  it('is found by the search', () => {
    const books = [book('a', null, cards()), book('b', null)]
    assert.deepEqual(filterBooks(books, 'mato a su').map(({ id }) => id), ['a'])
    assert.deepEqual(bookMatch(books[0] as Book, 'darrow'), { where: 'card', text: 'Darrow' })
  })
})

describe('the map', () => {
  it('never puts one thing over another, from one card to a hundred', () => {
    for (const counts of [[1], [2], [3], [2, 1], [4, 3, 2, 1], [20, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1], [40, 30, 20, 10]]) {
      const kinds = counts.map((_, k): CardKind => ({ id: `k${k}`, name: `Tipo ${k}`, shape: 'circle' }))
      const list = counts.flatMap((count, k) => Array.from({ length: count }, (_, i) => ({ id: `${k}-${i}`, kind: `k${k}`, name: `${k}-${i}` })))
      const map = cardMap({ kinds, cards: list, notes: [] })
      const boxes = [
        { ...map.book, width: BOOK_SIZE, height: BOOK_SIZE },
        ...map.hubs.map((h) => ({ ...h, ...HUB_BOX })),
        ...map.cards.map((c) => ({ ...c, ...CARD_BOX })),
      ]
      assert.equal(map.cards.length, list.length)
      for (const [i, a] of boxes.entries()) {
        assert.ok(Math.abs(a.x) + a.width / 2 <= map.extent.x + 0.01 && Math.abs(a.y) + a.height / 2 <= map.extent.y + 0.01)
        for (const b of boxes.slice(i + 1)) {
          assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2, `${counts}`)
        }
      }
    }
  })
  it('shows most cards of a crowded book as soon as it opens', () => {
    const list = [18, 6, 6].flatMap((count, k) => Array.from({ length: count }, (_, i) => ({ id: `${k}-${i}`, kind: DEFAULT_KINDS[k]?.id ?? '', name: `${k}-${i}` })))
    const map = cardMap({ kinds: [], cards: list, notes: [] })
    // The window of a 360dp phone at the smallest scale it opens at.
    const [halfWidth, halfHeight] = [328 / 2 / 0.6, 476 / 2 / 0.6]
    const whole = map.cards.filter(({ x, y }) => Math.abs(x) + CARD_BOX.width / 2 <= halfWidth && Math.abs(y) + CARD_BOX.height / 2 <= halfHeight)
    assert.ok(whole.length >= 20, `${whole.length} of ${list.length}`)
  })
  it('keeps two cards of one kind on the same side of the book', () => {
    const map = cardMap(removeCard(cards(), 'red'))
    const [a, b] = map.cards
    assert.ok(a && b && a.y > map.book.y && b.y > map.book.y)
    const [hub] = map.hubs
    // The pill on the line that joins them stays clear of the name of their kind.
    assert.ok(hub && linkCurve(a, b, map.book).middle.y - hub.y > HUB_BOX.height)
  })
  it('moves a card into the part that can be seen, and only as far as it takes', () => {
    assert.deepEqual([shiftInto(50, 90, 12, 300), shiftInto(-8, 32, 12, 300), shiftInto(280, 340, 12, 300)], [0, 20, -40])
    // Too large to fit: its start is what shows.
    assert.equal(shiftInto(100, 500, 12, 300), -88)
  })
  it('bends a line away from the book', () => {
    assert.ok(curveBetween({ x: -50, y: 100 }, { x: 50, y: 100 }, 10, 10, { x: 0, y: 0 }).middle.y > 100)
    assert.ok(curveBetween({ x: -50, y: -100 }, { x: 50, y: -100 }, 10, 10, { x: 0, y: 0 }).middle.y < -100)
  })
  it('is only the book without cards', () => assert.deepEqual(cardMap(NO_CARDS).cards, []))
})
