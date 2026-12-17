import { Image } from 'expo-image'
import { useEffect } from 'react'
import { useBook, useLibrary, useSettings } from './LibraryProvider'
import { findSharperCover, sharperCandidate, sharperCoverKey } from './sharper-cover'

/** Sizes as they arrive, without keeping the pictures in memory. */
async function load(url: string): Promise<{ width: number }> {
  const image = await Image.loadAsync(url)
  const { width } = image
  image.release()
  return { width }
}

/** On the page of a saved book, swaps a blurred cover for a sharper one of its edition, once per book. */
export function useSharperCover(id: string | undefined) {
  const library = useLibrary()
  const settings = useSettings()
  const book = useBook(id)
  const coverUrl = book?.coverUrl ?? null
  const isbn = book?.isbn ?? null

  useEffect(() => {
    if (!id || settings.text(sharperCoverKey(id)) || !sharperCandidate({ coverUrl, isbn })) return
    let open = true
    findSharperCover({ coverUrl, isbn }, load).then(
      (sharper) => {
        settings.setText(sharperCoverKey(id), '1')
        if (open && sharper) library.upgradeCover(id, sharper)
      },
      // Offline: tried again the next time the book is opened.
      () => {},
    )
    return () => {
      open = false
    }
  }, [id, coverUrl, isbn, library, settings])
}
