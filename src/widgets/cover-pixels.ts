import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { jpegPixels } from './tint'

/** Enough to tell the colours apart, and quick to go through. */
const SIZE = { width: 24, height: 36 }

/** The pixels of a tiny copy of a cover. */
export async function coverPixels(uri: string): Promise<ReturnType<typeof jpegPixels>> {
  const small = await ImageManipulator.manipulate(uri).resize(SIZE).renderAsync()
  const { base64 } = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true })
  return base64 ? jpegPixels(Uint8Array.from(atob(base64.replace(/\s/g, '')), (char) => char.charCodeAt(0))) : []
}
