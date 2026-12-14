import { strFromU8, unzipSync } from 'fflate'
import { bookKey, newBook, type Book } from '../library/book.ts'
import { toIsbn13 } from '../search/isbn.ts'

export class EpubError extends Error {
  override name = 'EpubError'
}

/** What an EPUB says about itself in its package file (OPF). */
export type EpubMetadata = {
  title: string
  authors: string[]
  isbn: string | null
  publishedYear: number | null
  description: string | null
}

const CONTAINER = 'META-INF/container.xml'

/** Only the named entries are inflated: the chapters and images of a large book are never decompressed. */
function readEntry(data: Uint8Array, name: string): string | null {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(data, { filter: (file) => file.name === name })
  } catch {
    throw new EpubError('Not a ZIP archive')
  }
  const entry = files[name]
  return entry ? strFromU8(entry) : null
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

const clean = (text: string) => decodeEntities(text).replace(/\s+/g, ' ').trim()

type Element = { attributes: string; text: string }

/** Every `<dc:name>` (any prefix) in the XML, with its raw attributes and decoded text. */
function elements(xml: string, name: string): Element[] {
  const pattern = new RegExp(`<(?:[\\w-]+:)?${name}\\b([^<>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}\\s*>)`, 'gi')
  return [...xml.matchAll(pattern)].map((match) => ({ attributes: match[1] ?? '', text: clean(match[2] ?? '') }))
}

function attribute(attributes: string, name: string): string | null {
  const match = new RegExp(`(?:^|\\s)(?:[\\w-]+:)?${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(attributes)
  return match ? decodeEntities(match[2] ?? match[3] ?? '') : null
}

/** Refinements by id: `<meta refines="#id" property="role">aut</meta>` gives role → id → "aut". */
function refinements(metadata: string, property: string): Map<string, string> {
  const values = new Map<string, string>()
  for (const meta of elements(metadata, 'meta')) {
    const refines = attribute(meta.attributes, 'refines')
    if (refines?.startsWith('#') && attribute(meta.attributes, 'property') === property) values.set(refines.slice(1), meta.text)
  }
  return values
}

/** The package file's path inside the ZIP: relative ("./"), absolute ("/") and escaped ("%20") forms included. */
function packagePath(container: string): string | null {
  const rootfiles = elements(container, 'rootfile')
  const rootfile =
    rootfiles.find((r) => attribute(r.attributes, 'media-type') === 'application/oebps-package+xml') ?? rootfiles[0]
  const path = rootfile ? attribute(rootfile.attributes, 'full-path') : null
  if (!path) return null
  let decoded = path
  try {
    decoded = decodeURIComponent(path)
  } catch {
    // A literal "%" in the name: keep it as written.
  }
  return decoded.replace(/^(?:\.\/|\/)+/, '')
}

// Calibre writes 0101-01-01 for "no date".
const plausibleYear = (year: number) => year >= 1400 && year <= new Date().getFullYear() + 1

/** Creators who are authors: EPUB 2 `opf:role`, or an EPUB 3 `<meta refines="#id" property="role">`. */
function authors(metadata: string): string[] {
  const roles = refinements(metadata, 'role')
  return elements(metadata, 'creator')
    .filter((creator) => {
      const id = attribute(creator.attributes, 'id')
      const role = attribute(creator.attributes, 'role') ?? (id ? roles.get(id) : undefined)
      return !role || role.toLowerCase() === 'aut'
    })
    .map((creator) => creator.text)
    .filter(Boolean)
}

/** The book an EPUB file describes. Throws EpubError when it is not an EPUB or has no title. */
export function readEpubMetadata(data: Uint8Array): EpubMetadata {
  const container = readEntry(data, CONTAINER)
  const opfPath = container ? packagePath(container) : null
  const opf = opfPath ? readEntry(data, opfPath) : null
  if (!opf) throw new EpubError('No package file')

  // Only the metadata block: chapters or the manifest may hold other <title> elements.
  // Capped so a malformed file cannot freeze the screen: real metadata is a few kilobytes.
  const metadata = (/<(?:[\w-]+:)?metadata\b[\s\S]*?<\/(?:[\w-]+:)?metadata\s*>/i.exec(opf)?.[0] ?? '').slice(0, 128 * 1024)
  const titles = elements(metadata, 'title')
  const titleTypes = refinements(metadata, 'title-type')
  const title = (
    titles.find((t) => titleTypes.get(attribute(t.attributes, 'id') ?? '') === 'main') ??
    titles.find((t) => !titleTypes.has(attribute(t.attributes, 'id') ?? '')) ??
    titles[0]
  )?.text
  if (!title) throw new EpubError('No title')

  const isbn =
    elements(metadata, 'identifier')
      .map((identifier) => toIsbn13(identifier.text.replace(/^urn:isbn:/i, '').replace(/^isbn:?/i, '')))
      .find(Boolean) ?? null
  const dates = elements(metadata, 'date')
  const published =
    dates.find((d) => attribute(d.attributes, 'event') === 'publication') ??
    dates.find((d) => !attribute(d.attributes, 'event')) ??
    dates[0]
  const year = Number(/^\d{4}/.exec(published?.text ?? '')?.[0])
  // Descriptions are usually escaped HTML: decode, then drop the tags.
  const description = clean((elements(metadata, 'description')[0]?.text ?? '').replace(/<[^<>]*>/g, ' '))

  return {
    title,
    authors: authors(metadata),
    isbn,
    publishedYear: plausibleYear(year) ? year : null,
    description: description || null,
  }
}

/** A "Por leer" book for the EPUB. The id is the ISBN or the title and author, so the same file maps to the same book. */
export function epubBook(meta: EpubMetadata, now: number): Book {
  return newBook(
    {
      id: `epub:${meta.isbn ?? bookKey(meta)}`,
      title: meta.title,
      authors: meta.authors,
      coverUrl: null,
      publishedYear: meta.publishedYear,
      pageCount: null,
      description: meta.description,
      isbn: meta.isbn,
    },
    'want',
    now,
  )
}
