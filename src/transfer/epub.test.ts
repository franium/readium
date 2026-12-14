import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { EpubError, epubBook, readEpubMetadata } from './epub.ts'

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`

function epub(metadata: string, extra: Record<string, Uint8Array> = {}): Uint8Array {
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">${metadata}</metadata>
  <manifest><item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest>
</package>`
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(CONTAINER),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/chapter1.xhtml': strToU8('<html><title>Not the book title</title></html>'),
    ...extra,
  })
}

describe('readEpubMetadata', () => {
  it('reads title, authors, ISBN, year and description from the package file', () => {
    const data = epub(`
      <dc:title>Tiempo de odio</dc:title>
      <dc:creator opf:role="aut" opf:file-as="Sapkowski, Andrzej">Andrzej Sapkowski</dc:creator>
      <dc:creator opf:role="trl">José María Faraldo</dc:creator>
      <dc:identifier id="uid">urn:uuid:1234</dc:identifier>
      <dc:identifier opf:scheme="ISBN">978-84-96173-10-1</dc:identifier>
      <dc:date>2004-05-01T00:00:00+00:00</dc:date>
      <dc:description>&lt;p&gt;La saga de &lt;b&gt;Geralt&lt;/b&gt; &amp;amp; Ciri.&lt;/p&gt;</dc:description>`)
    assert.deepEqual(readEpubMetadata(data), {
      title: 'Tiempo de odio',
      authors: ['Andrzej Sapkowski'],
      isbn: '9788496173101',
      publishedYear: 2004,
      description: 'La saga de Geralt & Ciri.',
    })
  })

  it('drops EPUB 3 creators refined as non-authors, and decodes entities', () => {
    const data = epub(`
      <dc:title>Crimen &amp; castigo</dc:title>
      <dc:creator id="a1">Fiódor Dostoyevski</dc:creator>
      <meta refines="#a1" property="role" scheme="marc:relators">aut</meta>
      <dc:creator id="t1">Rafael Cansinos</dc:creator>
      <meta refines="#t1" property="role" scheme="marc:relators">trl</meta>
      <dc:identifier>urn:isbn:8420674206</dc:identifier>`)
    const meta = readEpubMetadata(data)
    assert.equal(meta.title, 'Crimen & castigo')
    assert.deepEqual(meta.authors, ['Fiódor Dostoyevski'])
    assert.equal(meta.isbn, '9788420674209')
    assert.equal(meta.publishedYear, null)
    assert.equal(meta.description, null)
  })

  it('finds the package file wherever the container points, and ignores bad identifiers', () => {
    const opf = `<package><metadata><dc:title>Solo título</dc:title><dc:identifier>calibre:42</dc:identifier><dc:identifier>1234567890123</dc:identifier></metadata></package>`
    const data = zipSync({
      'META-INF/container.xml': strToU8(CONTAINER.replace('OEBPS/content.opf', 'book.opf')),
      'book.opf': strToU8(opf),
    })
    assert.deepEqual(readEpubMetadata(data), { title: 'Solo título', authors: [], isbn: null, publishedYear: null, description: null })
  })

  it('ignores Calibre\u2019s "no date" and prefers the publication date', () => {
    assert.equal(readEpubMetadata(epub('<dc:title>A</dc:title><dc:date>0101-01-01T00:00:00+00:00</dc:date>')).publishedYear, null)
    const dated = epub(`<dc:title>A</dc:title>
      <dc:date opf:event="modification">2020-01-01</dc:date>
      <dc:date opf:event="publication">1990-05-02</dc:date>`)
    assert.equal(readEpubMetadata(dated).publishedYear, 1990)
  })

  it('takes the main title when the subtitle comes first', () => {
    const data = epub(`
      <dc:title id="t2">El subtítulo</dc:title>
      <meta refines="#t2" property="title-type">subtitle</meta>
      <dc:title id="t1">El título</dc:title>
      <meta refines="#t1" property="title-type">main</meta>`)
    assert.equal(readEpubMetadata(data).title, 'El título')
  })

  it('finds the package file through relative or escaped paths and among several rootfiles', () => {
    const opf = strToU8('<package><metadata><dc:title>Ruta rara</dc:title></metadata></package>')
    const container = (rootfiles: string) =>
      strToU8(`<container><rootfiles>${rootfiles}</rootfiles></container>`)
    const relative = zipSync({ 'META-INF/container.xml': container('<rootfile full-path="./OEBPS/my%20content.opf" media-type="application/oebps-package+xml"/>'), 'OEBPS/my content.opf': opf })
    assert.equal(readEpubMetadata(relative).title, 'Ruta rara')
    const several = zipSync({
      'META-INF/container.xml': container('<rootfile full-path="book.pdf" media-type="application/pdf"/><rootfile full-path="/content.opf" media-type="application/oebps-package+xml"/>'),
      'content.opf': opf,
    })
    assert.equal(readEpubMetadata(several).title, 'Ruta rara')
  })

  it('stays fast on malformed metadata', () => {
    const started = Date.now()
    const junk = '<dc:creator '.repeat(50_000) + '&lt;'.repeat(300_000)
    assert.throws(() => readEpubMetadata(epub(`<dc:description>${junk}`)), EpubError)
    assert.ok(Date.now() - started < 2000, `took ${Date.now() - started} ms`)
  })

  it('rejects files that are not EPUBs or have no title', () => {
    assert.throws(() => readEpubMetadata(strToU8('%PDF-1.7 not a zip')), EpubError)
    assert.throws(() => readEpubMetadata(zipSync({ 'a.txt': strToU8('x') })), EpubError)
    assert.throws(() => readEpubMetadata(epub('<dc:title>  </dc:title>')), EpubError)
  })
})

describe('epubBook', () => {
  it('becomes a Por leer book with a stable id', () => {
    const now = Date.UTC(2026, 11, 14)
    const meta = { title: 'Tiempo de odio', authors: ['Andrzej Sapkowski'], isbn: '9788496173101', publishedYear: 2004, description: null }
    const book = epubBook(meta, now)
    assert.equal(book.id, 'epub:9788496173101')
    assert.equal(book.shelf, 'want')
    assert.equal(book.addedAt, now)
    assert.equal(book.coverUrl, null)
    assert.equal(epubBook({ ...meta, isbn: null }, now).id, epubBook({ ...meta, isbn: null, title: 'TIEMPO DE ODIO' }, now).id)
  })
})
