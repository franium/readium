/** "3 libros", "1 libro nuevo": a count of books with an optional adjective that agrees with it. */
export function books(count: number, adjective = ''): string {
  const one = count === 1
  const noun = one ? 'libro' : 'libros'
  return adjective ? `${count} ${noun} ${one ? adjective : `${adjective}s`}` : `${count} ${noun}`
}
