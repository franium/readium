import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

/**
 * Opens the system file picker and returns the file text, or null if the user cancelled.
 * On Android the picker's content:// URI is read directly: a copy in the shared cache sits outside
 * the app's sandbox in Expo Go, and expo-file-system rejects it with ERR_INVALID_PERMISSION.
 */
export async function pickTextFile(types: string[]): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: Platform.OS !== 'android', multiple: false })
  const asset = result.canceled ? undefined : result.assets[0]
  if (!asset) return null
  return new File(asset.uri).text()
}

/** Writes the text to a cache file and opens the share sheet (Drive, Files, email...). */
export async function shareTextFile(name: string, text: string, mimeType: string, dialogTitle: string) {
  const file = new File(Paths.cache, name)
  file.create({ overwrite: true })
  await file.write(text)
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle })
}

/** A picked file whose bytes are read only when needed, one at a time. */
export type PickedFile = { name: string; bytes: () => Promise<Uint8Array> }

/** Opens the system file picker for several files, or null if the user cancelled. */
export async function pickFiles(types: string[]): Promise<PickedFile[] | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: Platform.OS !== 'android', multiple: true })
  if (result.canceled) return null
  return result.assets.map((asset) => ({
    name: asset.name,
    bytes: async () => new Uint8Array(await new File(asset.uri).arrayBuffer()),
  }))
}
