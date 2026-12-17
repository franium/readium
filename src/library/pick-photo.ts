import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/** Lets the reader choose and crop a photo. Resolves a small JPEG in base64, or null if they cancel. */
async function pickPhoto(crop: Pick<ImagePicker.ImagePickerOptions, 'aspect' | 'shape'>, width: number): Promise<string | null> {
  // The system photo picker needs no permission: the app only sees the photo chosen.
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, ...crop })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return null
  const image = await ImageManipulator.manipulate(asset.uri).resize({ width }).renderAsync()
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true })
  if (!base64) throw new Error('The photo could not be encoded')
  return base64.replace(/\s/g, '')
}

/** Enough for the largest avatar, and about 30 KB: it lives in the settings and in every backup. */
export const pickProfilePhoto = () => pickPhoto({ aspect: [1, 1], shape: 'oval' }, 384)

/** A cover as an address that holds the picture itself, so it goes wherever the book does, backups included. */
export async function pickCover(): Promise<string | null> {
  const photo = await pickPhoto({ aspect: [2, 3] }, 400)
  return photo && `data:image/jpeg;base64,${photo}`
}
