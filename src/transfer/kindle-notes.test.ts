import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { zlibSync } from 'fflate'
import { isNotebookOf, kindleNotes } from './kindle-notes.ts'
import { PdfError, pdfPages } from './pdf-text.ts'

/** A piece of text as Kindle draws it: [bold, x, y, its pieces on that line]. */
type Piece = [boolean, number, number, ...string[]]

const latin = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0))
const packed = (text: string) => String.fromCharCode(...zlibSync(latin(text)))
/** Its fonts number the letters in their own way; here, eleven places away. */
const SHIFT = 11
const glyphs = (text: string) => [...text].map((char) => String.fromCharCode((char.charCodeAt(0) + SHIFT) >> 8, (char.charCodeAt(0) + SHIFT) & 255)).join('')
const hex = (text: string) => [...glyphs(text)].map((byte) => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('')
const literal = (text: string) => glyphs(text).replace(/[\\()]/g, '\\$&').replace(/\r/g, '\\r')

/** A PDF built like those of Kindle. `packObjects` keeps its dictionaries in a compressed object, as other writers do. */
function pdf(pages: Piece[][], packObjects = false): Uint8Array {
  const cmap = `begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfrange <${hex(' ')}> <${hex('~')}> <0020> <${hex('¡')}> <${hex('ÿ')}> <00A1> endbfrange 1 beginbfchar <${hex('—')}> <2014> endbfchar endcmap`
  const objects: [number, string, string?][] = [
    [1, '<</Pages 2 0 R /Type/Catalog>>'],
    [2, `<</Count ${pages.length}/Kids[${pages.map((_, i) => ` ${10 + i * 2} 0 R `).join('')}]/Type/Pages/Resources<</Font 3 0 R >>>>`],
    [3, '<</F1 4 0 R /F2 5 0 R >>'],
    [4, '<</BaseFont/AAAAAA+AmazonEmber-Bold/Encoding/Identity-H/Subtype/Type0/ToUnicode 6 0 R /Type/Font>>'],
    [5, '<</BaseFont/AAAAAB+AmazonEmber-Regular/Encoding/Identity-H/Subtype/Type0/ToUnicode 6 0 R /Type/Font>>'],
    [6, '', cmap],
  ]
  pages.forEach((pieces, i) => {
    const drawing = pieces.map(([bold, x, y, ...words], at) =>
      `BT ${x} ${y} Td 27 TL /${bold ? 'F1' : 'F2'} 18 Tf ${words.map((word, w) => ((at + w) % 2 ? `<${hex(word)}> Tj` : `(${literal(word)}) Tj`)).join(' ')} T* ET`)
    objects.push([10 + i * 2, `<</Contents[ ${11 + i * 2} 0 R ]/Parent 2 0 R /Type/Page>>`], [11 + i * 2, '', `q .57 0 0 .57 0 0 cm\n${drawing.join('\n')}\nQ`])
  })
  const stream = (number: number, dict: string, content: string) => `${number} 0 obj\r\n<<${dict}/Filter/FlateDecode/Length ${packed(content).length}>>stream\r\n${packed(content)}\r\nendstream\r\nendobj\r\n`
  const plain = objects.filter(([, , content]) => content === undefined)
  let body = objects.map(([number, , content]) => (content === undefined ? '' : stream(number, '', content))).join('')
  if (packObjects) {
    let at = 0
    const index = plain.map(([number, dict]) => {
      at += dict.length + 1
      return `${number} ${at - dict.length - 1}`
    }).join(' ') + ' '
    body += stream(90, `/Type/ObjStm/N ${plain.length}/First ${index.length}`, index + plain.map(([, dict]) => dict).join(' '))
  } else body += plain.map(([number, dict]) => `${number} 0 obj\r\n${dict}\r\nendobj\r\n`).join('')
  return latin(`%PDF-1.6\r\n${body}trailer\r\n<</Root 1 0 R>>\r\n%%EOF`)
}

const NOTEBOOK: Piece[][] = [
  [
    [true, 975, 44, '1'],
    [true, 211, 1262, 'Don ', 'Quijote: ', 'edición ', '(anotada)'],
    [false, 211, 1226, 'de ', 'Miguel de Cervantes'],
    [true, 50, 1074, 'Notas ', '(3)'],
    [false, 50, 1050, '3 subrayados ', '| ', 'Amarillo (3)'],
    [true, 50, 988, 'Primera parte'],
    [true, 66, 910, 'Página ', '78'],
    [true, 149, 910, ' | ', 'Resaltar ', '(Amarillo)'],
    [false, 82, 875, 'En un lugar de la Mancha, ', 'de cuyo '],
    [false, 82, 848, 'nombre no quiero acordarme. —'],
    [false, 82, 821, '¿Quién? ', '—dijo.'],
    [false, 66, 797, '19 dic 2026'],
    [true, 66, 700, 'Página 80 | Nota'],
    [false, 82, 680, 'Buscar esto'],
    [false, 66, 660, '19 dic 2026'],
    [true, 66, 146, 'Página 81 | Resaltar (Azul)'],
    [false, 82, 111, 'La libertad, Sancho, es uno'],
  ],
  [
    [true, 975, 44, '2'],
    [false, 82, 1324, 'de los más preciosos dones'],
    [false, 66, 1192, '20 dic 2026'],
    [true, 50, 1100, 'Segunda parte'],
    [true, 66, 1050, 'Página 90 | Resaltar (Amarillo)'],
    [false, 82, 1020, 'Uno (y dos)'],
    [false, 66, 1000, '20 dic 2026'],
  ],
]
const QUOTES = ['En un lugar de la Mancha, de cuyo nombre no quiero acordarme. —¿Quién? —dijo.', 'La libertad, Sancho, es uno de los más preciosos dones', 'Uno (y dos)']

describe('Kindle notebook', () => {
  it('takes the passages alone, also across pages, and leaves the reader’s own notes', () => {
    assert.deepEqual(kindleNotes(pdf(NOTEBOOK)), { title: 'Don Quijote: edición (anotada)', quotes: QUOTES })
    assert.deepEqual(kindleNotes(pdf(NOTEBOOK, true)).quotes, QUOTES)
  })
  it('finds none in another PDF, and says when it is not one', () => {
    assert.deepEqual(kindleNotes(pdf([[[false, 50, 700, 'Una factura | total']]])).quotes, [])
    assert.deepEqual(pdfPages(pdf([[]])), [[]])
    for (const bad of ['', 'hola', '<html>']) assert.throws(() => kindleNotes(latin(bad)), PdfError)
    // One that did not finish downloading.
    assert.throws(() => kindleNotes(pdf(NOTEBOOK).slice(0, 900)), PdfError)
  })
  it('knows the book by its title, with a subtitle or without it', () => {
    const of = (title: string, book: string) => isNotebookOf({ title, quotes: [] }, { title: book })
    assert.ok(of('Amanecer rojo: Ciencia ficción distópica y épica', 'Amanecer rojo'))
    assert.ok(of('Amanecer Rojo', 'Amanecer rojo (Amanecer rojo 1)'))
    assert.ok(!of('Dune', 'Amanecer rojo'))
    assert.ok(!of('Ello', 'Aquello'))
  })
})
