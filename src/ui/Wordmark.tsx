import { Text } from 'react-native'
import { useTheme } from './theme'

/** The `readium.` logotype. Takes the face and size of the title it is placed in. */
export function Wordmark() {
  const theme = useTheme()
  return (
    <>
      readium<Text style={{ color: theme.accent }}>.</Text>
    </>
  )
}
