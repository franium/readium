import { toIsbn13 } from './isbn.ts'

const URL_PATTERN = /https?:\/\/\S+/gi
const MAX_QUERY = 120

/** A dash-separated slug, "the-name-of-the-wind", as words. */
const words = (slug: string) => decodeURIComponent(slug).replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim()

/** What a link to a book page says about the book: its ISBN, or its title in the address. */
function fromUrl(url: URL): string | null {
  const path = url.pathname
  // Amazon: /Title-Words-Author/dp/8445000667, the code an ISBN-10 for printed books.
  const amazon = path.match(/^\/(?:([^/]+)\/)?(?:dp|gp\/product)\/([A-Z0-9]{10})/i)
  if (amazon) {
    const isbn = toIsbn13(amazon[2])
    if (isbn) return `isbn:${isbn}`
    return amazon[1] ? words(amazon[1]) : null
  }
  // Goodreads: /book/show/1234.The_Name_of_the_Wind or /book/show/1234-the-name-of-the-wind.
  const goodreads = path.match(/\/book\/show\/\d+[.-]([^/?#]+)/)
  if (goodreads?.[1]) return words(goodreads[1])
  const isbnInPath = path.match(/(97[89][\d-]{10,14}|\b\d{9}[\dX]\b)/i)
  const isbn = toIsbn13(isbnInPath?.[1])
  if (isbn) return `isbn:${isbn}`
  // Any other shop or catalogue: the last part of the address that reads like a title.
  const last = path.split('/').filter((part) => /[a-z]{3,}.*[-_]/i.test(part) && !/\.(html?|php|aspx?)$/i.test(part)).at(-1)
  // Shops end the slug with their own codes: "la-sombra-del-viento_978-84-08-17".
  return last ? words(last.replace(/\.[a-z]+$/i, '').replace(/[_-][\d-]+$/, '')) : null
}

/**
 * The search to open for text shared from another app: an ISBN wherever it appears, the book a
 * shop or Goodreads link points to, or else the words shared without their links.
 */
export function queryFromShare(text: string): string | null {
  const plain = text.replace(URL_PATTERN, ' ')
  const isbn = toIsbn13(plain.match(/(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dX]/i)?.[0]?.replace(/[-\s]/g, ''))
  if (isbn) return `isbn:${isbn}`
  for (const link of text.match(URL_PATTERN) ?? []) {
    try {
      const found = fromUrl(new URL(link))
      if (found) return found.slice(0, MAX_QUERY)
    } catch {
      // Not a link after all.
    }
  }
  const rest = plain.replace(/\s+/g, ' ').trim()
  return rest.length >= 2 ? rest.slice(0, MAX_QUERY) : null
}
