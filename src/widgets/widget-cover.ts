import { Directory, File } from 'expo-file-system'
import { widgetsDirectory } from 'expo-widgets'
import { largeCoverUrl, type Book } from '@/library/book'

const DATA_PREFIX = /^data:image\/\w+;base64,/

/** A short name for an address, so that a new cover is a new file. */
function fingerprint(text: string): string {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0
  return (hash >>> 0).toString(36)
}

/** Leaves the cover where the widget can read it, and removes the others. Empty when there is none or it cannot be fetched. */
export async function widgetCover(book: Book | null): Promise<string> {
  const url = largeCoverUrl(book?.coverUrl ?? null)
  if (!url || !widgetsDirectory) return ''
  try {
    const folder = new Directory(widgetsDirectory)
    const file = new File(folder, `cover-${fingerprint(url)}.jpg`)
    if (!file.exists) {
      if (DATA_PREFIX.test(url)) {
        file.create()
        await file.write(Uint8Array.from(atob(url.replace(DATA_PREFIX, '')), (char) => char.charCodeAt(0)))
      } else {
        await File.downloadFileAsync(url, file)
      }
    }
    for (const other of folder.list()) if (other instanceof File && other.name !== file.name) other.delete()
    return file.uri
  } catch (error) {
    if (__DEV__) console.warn('[widget] no cover', error)
    return ''
  }
}
