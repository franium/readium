import { Image } from 'expo-image'
import { useState } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Text } from './Text'
import { radius, useTheme } from './theme'

type Props = {
  uri?: string | null
  title: string
  width: number
  style?: StyleProp<ViewStyle>
}

/** Book cover at a fixed 2:3 ratio; a tonal title card stands in when there is no image. */
export function Cover({ uri, title, width, style }: Props) {
  const theme = useTheme()
  const height = Math.round(width * 1.5)
  const corner = width >= 120 ? radius.lg : radius.sm
  // Covers that fail to load (e.g. ISBN covers that do not exist) fall back to the title card.
  const [failedUri, setFailedUri] = useState<string | null>(null)
  const showImage = Boolean(uri) && uri !== failedUri

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Portada de ${title}`}
      style={[
        styles.frame,
        { width, height, borderRadius: corner, backgroundColor: theme.primaryContainer },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: uri ?? undefined }}
          onError={() => setFailedUri(uri ?? null)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={160}
          cachePolicy="memory-disk"
          recyclingKey={uri}
        />
      ) : (
        <Text
          variant={width >= 120 ? 'titleMedium' : 'labelSmall'}
          color={theme.onPrimaryContainer}
          numberOfLines={4}
          style={styles.fallback}
        >
          {title}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', justifyContent: 'flex-end' },
  fallback: { padding: 8 },
})
