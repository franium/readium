import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

/**
 * Opens the system file picker, or null if the user cancelled.
 * On Android the picker's content:// URI is read directly: a copy in the shared cache sits outside
 * the app's sandbox in Expo Go, and expo-file-system rejects it with ERR_INVALID_PERMISSION.
 */
async function pickFile(types: string[]): Promise<File | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: Platform.OS !== 'android', multiple: false })
  const asset = result.canceled ? undefined : result.assets[0]
  return asset ? new File(asset.uri) : null
}

export async function pickTextFile(types: string[]): Promise<string | null> {
  return (await pickFile(types))?.text() ?? null
}

export async function pickBytes(types: string[]): Promise<Uint8Array | null> {
  return (await pickFile(types))?.bytes() ?? null
}

/** Writes the text to a cache file and opens the share sheet (Drive, Files, email...). */
export async function shareTextFile(name: string, text: string, mimeType: string, dialogTitle: string) {
  const file = new File(Paths.cache, name)
  file.create({ overwrite: true })
  await file.write(text)
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle })
}
