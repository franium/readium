import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { jpegPixels, tintOf } from './tint'

/** Enough to tell the colours apart, and quick to go through. */
const SIZE = { width: 24, height: 36 }

const known = new Map<string, string>()

/** The colours of a cover already in the widget's folder, as the widget takes them; empty when there are none. */
export async function widgetTint(cover: string): Promise<string> {
  if (!cover) return ''
  const before = known.get(cover)
  if (before !== undefined) return before
  try {
    const small = await ImageManipulator.manipulate(cover).resize(SIZE).renderAsync()
    const { base64 } = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true })
    const tint = base64 ? tintOf(jpegPixels(Uint8Array.from(atob(base64.replace(/\s/g, '')), (char) => char.charCodeAt(0)))) : null
    const colours = tint ? [tint.surface, tint.muted, tint.track, tint.button, tint.onButton].join() : ''
    known.set(cover, colours)
    return colours
  } catch (error) {
    if (__DEV__) console.warn('[widget] no colours', error)
    return ''
  }
}
