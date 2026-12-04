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
