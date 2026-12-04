import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/** Opens the system file picker and returns the file text, or null if the user cancelled. */
export async function pickTextFile(types: string[]): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false })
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
