import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** Enough for the largest avatar, and about 30 KB: it lives in the settings and in every backup. */
const PHOTO_SIZE = 384

/** Lets the reader choose and crop a photo. Resolves a small JPEG in base64, or null if they cancel. */
export async function pickProfilePhoto(): Promise<string | null> {
  // The system photo picker needs no permission: the app only sees the photo chosen.
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
    shape: 'oval',
  })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return null
  const image = await ImageManipulator.manipulate(asset.uri).resize({ width: PHOTO_SIZE }).renderAsync()
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true })
  if (!base64) throw new Error('The photo could not be encoded')
  return base64.replace(/\s/g, '')
}
