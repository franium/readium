import { Redirect } from 'expo-router'
import { homeSummary } from '@/library/book'
import { useBooks } from '@/library/LibraryProvider'
import { useNow } from '@/ui/useNow'

/**
 * The "Anotar página" shortcut of the app icon: the book being read, ready to note where the reader
 * is. With nothing being read, Inicio.
 */
export default function NoteScreen() {
  const books = useBooks()
  const now = useNow()
  const book = homeSummary(books, now).reading[0]
  return <Redirect href={book ? { pathname: '/book/[id]', params: { id: book.id, note: '1' } } : '/'} />
}
