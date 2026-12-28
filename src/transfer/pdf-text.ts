import { unzlibSync } from 'fflate'

/**
 * Just enough of a PDF to read its text back, line by line: objects, compressed or not, fonts with their
 * ToUnicode table, and the operators that place and show text. Encrypted files and scanned pages have none.
 */

export type PdfLine = { text: string; x: number; bold: boolean }

export class PdfError extends Error {
  override name = 'PdfError'
}

type Dict = { [key: string]: Value }
type Value = number | Value[] | { name: string } | { bytes: string } | { ref: number } | { op: string } | { dict: Dict }
/** What an object holds; `at` is where its stream starts in the file. */
type Stored = { value: Value; stream?: string }

const SPACE = /[\0\t\n\f\r ]/
const DELIMITER = /[()<>[\]{}/%]/
const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }

/** Reads values one after another, from a file or from the drawing of a page. */
class Reader {
  private readonly source: string
  at: number
  constructor(source: string, at = 0) {
    this.source = source
    this.at = at
  }

  /** The next value; null at the end, or at the closing mark of what holds it. */
  next(): Value | null {
    this.skip()
    const { source } = this
    const char = source[this.at]
    if (char === undefined) return null
    if (char === '(') return { bytes: this.literal() }
    if (source.startsWith('<<', this.at)) {
      this.at += 2
      return { dict: this.dict() }
    }
    if (source.startsWith('>>', this.at)) {
      this.at += 2
      return null
    }
    if (char === '<') return { bytes: this.hex() }
    if (char === '[') {
      this.at += 1
      return this.list()
    }
    if (char === ']') {
      this.at += 1
      return null
    }
    if (char === '/') {
      this.at += 1
      return { name: this.word().replace(/#([\dA-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))) }
    }
    const word = this.word()
    if (word === '') {
      // A stray mark: past it, or this would never end.
      this.at += 1
      return { op: char }
    }
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(word) ? Number(word) : { op: word }
  }

  private skip() {
    for (;;) {
      const char = this.source[this.at]
      if (char === undefined) return
      if (char === '%') while (this.at < this.source.length && !/[\r\n]/.test(this.source[this.at] as string)) this.at += 1
      else if (SPACE.test(char)) this.at += 1
      else return
    }
  }

  private word(): string {
    const start = this.at
    for (let char = this.source[this.at]; char !== undefined && !SPACE.test(char) && !DELIMITER.test(char); char = this.source[this.at]) this.at += 1
    return this.source.slice(start, this.at)
  }

  private list(): Value[] {
    const items: Value[] = []
    for (let item = this.next(); item !== null; item = this.next()) {
      // `12 0 R` is one value: a reference to the object 12.
      if (typeof item === 'object' && 'op' in item && item.op === 'R' && items.length >= 2) {
        const [ref] = items.splice(-2)
        items.push({ ref: ref as number })
      } else items.push(item)
    }
    return items
  }

  private dict(): Dict {
    const items = this.list()
    const dict: Dict = {}
    for (let i = 0; i + 1 < items.length; i += 2) {
      const key = nameOf(items[i])
      if (key !== null) dict[key] = items[i + 1] as Value
    }
    return dict
  }

  private hex(): string {
    const end = this.source.indexOf('>', this.at)
    const digits = this.source.slice(this.at + 1, end < 0 ? undefined : end).replace(/[^\dA-F]/gi, '')
    this.at = end < 0 ? this.source.length : end + 1
    return (digits.match(/..?/g) ?? []).map((pair) => String.fromCharCode(parseInt(pair.padEnd(2, '0'), 16))).join('')
  }

  private literal(): string {
    const { source } = this
    let text = ''
    let depth = 0
    for (this.at += 1; this.at < source.length; this.at += 1) {
      const char = source[this.at] as string
      if (char === '\\') {
        const octal = /^[0-7]{1,3}/.exec(source.slice(this.at + 1, this.at + 4))?.[0]
        if (octal) {
          text += String.fromCharCode(parseInt(octal, 8) & 255)
          this.at += octal.length
          continue
        }
        this.at += 1
        const escaped = source[this.at] as string
        if (escaped === '\r' && source[this.at + 1] === '\n') this.at += 1
        // A line cut in the file, not in the text.
        if (escaped !== '\r' && escaped !== '\n') text += ESCAPES[escaped] ?? escaped
        continue
      }
      if (char === ')' && depth === 0) {
        this.at += 1
        return text
      }
      if (char === '(') depth += 1
      if (char === ')') depth -= 1
      text += char
    }
    return text
  }
}

const nameOf = (value: Value | undefined) => (typeof value === 'object' && 'name' in value ? value.name : null)

/** A character for each byte: too many at once do not fit in one call. */
function binary(bytes: Uint8Array): string {
  const parts: string[] = []
  for (let at = 0; at < bytes.length; at += 8192) parts.push(String.fromCharCode(...bytes.subarray(at, at + 8192)))
  return parts.join('')
}

class Document {
  private readonly objects = new Map<number, Stored>()

  constructor(source: string) {
    const start = /(\d+)\s+\d+\s+obj\b/g
    for (let match = start.exec(source); match; match = start.exec(source)) {
      const reader = new Reader(source, start.lastIndex)
      const value = reader.next()
      if (value === null) continue
      const stored: Stored = { value }
      const mark = /^\s*stream\r?\n/.exec(source.slice(reader.at, reader.at + 32))
      if (mark) {
        const from = reader.at + mark[0].length
        const length = this.dict(value).Length
        const to = typeof length === 'number' ? from + length : source.indexOf('endstream', from)
        stored.stream = source.slice(from, to < 0 ? undefined : to)
        start.lastIndex = to < 0 ? source.length : to
      } else start.lastIndex = reader.at
      this.objects.set(Number(match[1]), stored)
    }
    // Objects kept together inside a compressed one: their numbers and places come first.
    for (const { value } of [...this.objects.values()]) {
      const { Type, N, First } = this.dict(value)
      if (nameOf(Type) !== 'ObjStm' || typeof N !== 'number' || typeof First !== 'number') continue
      const content = this.content(value)
      const index = new Reader(content)
      for (let i = 0; i < N; i += 1) {
        const [number, at] = [index.next(), index.next()]
        if (typeof number !== 'number' || typeof at !== 'number') break
        const inner = new Reader(content, First + at).next()
        if (inner !== null && !this.objects.has(number)) this.objects.set(number, { value: inner })
      }
    }
  }

  resolve(value: Value | undefined): Value | undefined {
    return typeof value === 'object' && 'ref' in value ? this.objects.get(value.ref)?.value : value
  }

  dict(value: Value | undefined): Dict {
    const found = this.resolve(value)
    return typeof found === 'object' && 'dict' in found ? found.dict : {}
  }

  /** The stream of an object, uncompressed. */
  content(value: Value | undefined): string {
    const holder = typeof value === 'object' && 'ref' in value ? this.objects.get(value.ref) : [...this.objects.values()].find((stored) => stored.value === value)
    if (holder?.stream === undefined) return ''
    const filter = this.resolve(this.dict(holder.value).Filter)
    const filters = Array.isArray(filter) ? filter.map((item) => nameOf(this.resolve(item))) : filter ? [nameOf(filter)] : []
    if (filters.length === 0) return holder.stream
    if (filters.length > 1 || filters[0] !== 'FlateDecode') return ''
    return binary(unzlibSync(Uint8Array.from(holder.stream, (char) => char.charCodeAt(0))))
  }

  pages(): { contents: Value | undefined; resources: Value | undefined }[] {
    const catalog = [...this.objects.values()].map(({ value }) => this.dict(value)).find(({ Type }) => nameOf(Type) === 'Catalog')
    if (!catalog) throw new Error('No pages')
    const seen = new Set<Dict>()
    const walk = (node: Value | undefined, inherited: Value | undefined): ReturnType<Document['pages']> => {
      const dict = this.dict(node)
      if (seen.has(dict)) return []
      seen.add(dict)
      const resources = dict.Resources ?? inherited
      const kids = this.resolve(dict.Kids)
      return Array.isArray(kids) ? kids.flatMap((kid) => walk(kid, resources)) : [{ contents: dict.Contents, resources }]
    }
    return walk(catalog?.Pages, undefined)
  }
}

type Font = { bold: boolean; read: (bytes: string) => string }

const code = (bytes: string) => [...bytes].reduce((sum, char) => sum * 256 + char.charCodeAt(0), 0)
/** UTF-16, two bytes each. */
const unicode = (bytes: string) => (bytes.match(/[^]{2}/g) ?? []).map((pair) => String.fromCharCode(code(pair))).join('')

function fontOf(document: Document, value: Value): Font {
  const { BaseFont, Subtype, ToUnicode } = document.dict(value)
  const width = nameOf(Subtype) === 'Type0' ? 2 : 1
  const known = new Map<number, string>()
  const reader = new Reader(document.content(ToUnicode))
  const operands: Value[] = []
  const bytes = (item: Value | undefined) => (typeof item === 'object' && 'bytes' in item ? item.bytes : '')
  for (let item = reader.next(); item !== null; item = reader.next()) {
    if (!(typeof item === 'object' && 'op' in item)) {
      operands.push(item)
      continue
    }
    if (item.op === 'endbfchar') for (let i = 0; i + 1 < operands.length; i += 2) known.set(code(bytes(operands[i])), unicode(bytes(operands[i + 1])))
    if (item.op === 'endbfrange') {
      for (let i = 0; i + 2 < operands.length; i += 3) {
        const [first, last, to] = [code(bytes(operands[i])), code(bytes(operands[i + 1])), operands[i + 2]]
        const base = unicode(bytes(to))
        for (let at = first; at <= Math.min(last, first + 0xffff); at += 1) {
          // The last letter of the first one counts up, unless each one is given.
          known.set(at, Array.isArray(to) ? unicode(bytes(to[at - first])) : base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + at - first))
        }
      }
    }
    operands.length = 0
  }
  return {
    bold: /bold|black|heavy/i.test(nameOf(BaseFont) ?? ''),
    read: (shown) => (shown.match(width === 2 ? /[^]{2}/g : /[^]/g) ?? []).map((char) => known.get(code(char)) ?? (width === 1 ? char : '')).join(''),
  }
}

type Matrix = readonly [number, number, number, number, number, number]
const NONE: Matrix = [1, 0, 0, 1, 0, 0]
const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
]

function pageLines(content: string, fonts: Map<string, Font>): PdfLine[] {
  const lines: PdfLine[] = []
  const reader = new Reader(content)
  const operands: Value[] = []
  const saved: Matrix[] = []
  let page = NONE
  let line = NONE
  let leading = 0
  let font: Font | undefined
  let height: number | null = null
  const number = (at: number) => (typeof operands[at] === 'number' ? operands[at] : 0)
  const matrix = (): Matrix => [number(0), number(1), number(2), number(3), number(4), number(5)]
  const move = (x: number, y: number) => {
    line = times([1, 0, 0, 1, x, y], line)
  }
  const show = (value: Value | undefined) => {
    if (!font || typeof value !== 'object' || !('bytes' in value)) return
    const text = font.read(value.bytes)
    const [, , , , x, y] = times(line, page)
    const last = lines.at(-1)
    // The same height is the same line, however many pieces it is written in.
    if (last && height !== null && Math.abs(y - height) < 1) last.text += text
    else lines.push({ text, x, bold: font.bold })
    height = y
  }
  for (let item = reader.next(); item !== null; item = reader.next()) {
    if (!(typeof item === 'object' && 'op' in item)) {
      operands.push(item)
      continue
    }
    const { op } = item
    if (op === 'q') saved.push(page)
    else if (op === 'Q') page = saved.pop() ?? NONE
    else if (op === 'cm') page = times(matrix(), page)
    else if (op === 'BT') line = NONE
    else if (op === 'Tm') line = matrix()
    else if (op === 'TL') leading = number(0)
    else if (op === 'Td') move(number(0), number(1))
    else if (op === 'TD') {
      leading = -number(1)
      move(number(0), number(1))
    } else if (op === 'T*') move(0, -leading)
    else if (op === 'Tf') font = fonts.get(nameOf(operands[0]) ?? '')
    else if (op === 'Tj') show(operands[0])
    else if (op === "'" || op === '"') {
      move(0, -leading)
      show(operands.at(-1))
    } else if (op === 'TJ' && Array.isArray(operands[0])) for (const piece of operands[0]) show(piece)
    operands.length = 0
  }
  return lines
}

/** The lines of text of each page, as they were drawn. Throws a `PdfError` when it is no PDF, or a broken one. */
export function pdfPages(bytes: Uint8Array): PdfLine[][] {
  const source = binary(bytes)
  if (!source.slice(0, 1024).includes('%PDF-')) throw new PdfError('Not a PDF')
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(source)) throw new PdfError('Encrypted')
  try {
    const document = new Document(source)
    const fonts = new Map<Value, Font>()
    return document.pages().map(({ contents, resources }) => {
      const own = new Map<string, Font>()
      for (const [name, value] of Object.entries(document.dict(document.dict(resources).Font))) {
        const key = document.resolve(value) ?? value
        const font = fonts.get(key) ?? fontOf(document, value)
        fonts.set(key, font)
        own.set(name, font)
      }
      const parts = document.resolve(contents)
      return pageLines((Array.isArray(parts) ? parts : contents === undefined ? [] : [contents]).map((part) => document.content(part)).join('\n'), own)
    })
  } catch (error) {
    throw new PdfError(`Broken PDF: ${String(error)}`)
  }
}
