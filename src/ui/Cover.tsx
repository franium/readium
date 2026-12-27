import { Image } from 'expo-image'
import { useState, type ComponentRef, type Ref } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Icon } from './Icon'
import { Text } from './Text'
import { radius, useTheme } from './theme'

type Props = {
  uri?: string | null
  /** Shown while `uri` loads and when it fails, such as a smaller copy already on the phone. */
  fallbackUri?: string | null
  title: string
  width: number
  style?: StyleProp<ViewStyle>
  /** Lets a caller measure the cover on screen (the book screen grows it into its hero). */
  ref?: Ref<ComponentRef<typeof View>>
}

/** Narrower covers sit next to their title in a row, and would break its words: they show an icon. */
const TITLE_MIN_WIDTH = 80

/** Book cover at a fixed 2:3 ratio; a sand title card, seen on the green cards too, stands in when there is no image. */
export function Cover({ uri, fallbackUri, title, width, style, ref }: Props) {
  const theme = useTheme()
  const height = Math.round(width * 1.5)
  const corner = width >= 120 ? radius.lg : radius.sm
  // Covers that fail to load (e.g. ISBN covers that do not exist) fall back to the title card.
  const [failed, setFailed] = useState<readonly string[]>([])
  const shown = [uri, fallbackUri].find((candidate) => candidate && !failed.includes(candidate))

  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Portada de ${title}`}
      style={[
        styles.frame,
        { width, height, borderRadius: corner, backgroundColor: theme.secondaryContainer },
        style,
      ]}
    >
      {shown ? (
        <Image
          source={{ uri: shown }}
          onError={() => setFailed((before) => [...before, shown])}
          style={StyleSheet.absoluteFill}
          placeholder={fallbackUri && fallbackUri !== shown && !failed.includes(fallbackUri) ? { uri: fallbackUri } : undefined}
          placeholderContentFit="cover"
          contentFit="cover"
          transition={160}
          cachePolicy="memory-disk"
          recyclingKey={shown}
        />
      ) : width < TITLE_MIN_WIDTH ? (
        <Icon name="book_2" color={theme.onSecondaryContainer} style={styles.icon} />
      ) : (
        <Text
          variant={width >= 120 ? 'titleMedium' : 'labelSmall'}
          color={theme.onSecondaryContainer}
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
  icon: { position: 'absolute', top: 0, bottom: 0, alignSelf: 'center', textAlignVertical: 'center' },
})
