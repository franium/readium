/**
 * Returns the ISBN-13 a scanned EAN-13 barcode encodes, or null when it is not a book barcode
 * (books use the 978/979 "Bookland" prefixes) or the check digit is wrong.
 */
export function isbnFromBarcode(data: string): string | null {
  const digits = data.replace(/[\s-]/g, '')
  if (!/^97[89]\d{10}$/.test(digits)) return null
  const sum = [...digits.slice(0, 12)].reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 1 : 3), 0)
  return (10 - (sum % 10)) % 10 === Number(digits[12]) ? digits : null
}

/** Normalizes an ISBN-10 or ISBN-13 (hyphens and spaces allowed) to ISBN-13, or null when invalid. */
export function toIsbn13(value: string | null | undefined): string | null {
  const raw = (value ?? '').replace(/[\s-]/g, '').toUpperCase()
  if (/^\d{13}$/.test(raw)) return isbnFromBarcode(raw)
  if (!/^\d{9}[\dX]$/.test(raw)) return null
  const check10 = [...raw].reduce((total, c, i) => total + (c === 'X' ? 10 : Number(c)) * (10 - i), 0)
  if (check10 % 11 !== 0) return null
  const body = `978${raw.slice(0, 9)}`
  const sum = [...body].reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 1 : 3), 0)
  return `${body}${(10 - (sum % 10)) % 10}`
}

/** The ISBN-10 of a 978-prefixed ISBN-13, or null: 979 ISBNs have no ISBN-10. */
export function isbn10From13(isbn13: string): string | null {
  if (!/^978\d{10}$/.test(isbn13)) return null
  const body = isbn13.slice(3, 12)
  const check = (11 - ([...body].reduce((total, d, i) => total + Number(d) * (10 - i), 0) % 11)) % 11
  return `${body}${check === 10 ? 'X' : check}`
}
