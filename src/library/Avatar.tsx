import { Image } from 'expo-image'
import { StyleSheet, View } from 'react-native'
import { Icon } from '@/ui/Icon'
import { Text } from '@/ui/Text'
import { radius, useTheme } from '@/ui/theme'
import { useProfile } from './LibraryProvider'

/** The reader's photo, or else their initial. Decorative: the name is always next to it. */
export function Avatar({ size }: { size: number }) {
  const theme = useTheme()
  const { name, photo } = useProfile()
  const initial = name ? [...name][0]?.toLocaleUpperCase('es') : undefined
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, backgroundColor: theme.secondaryContainer }]}
    >
      {photo ? (
        <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} contentFit="cover" style={StyleSheet.absoluteFill} />
      ) : initial ? (
        <Text
          variant="headlineMedium"
          color={theme.onSecondaryContainer}
          allowFontScaling={false}
          style={{ fontSize: size * 0.42, lineHeight: size * 0.58 }}
        >
          {initial}
        </Text>
      ) : (
        <Icon name="person" size={size * 0.45} color={theme.onSecondaryContainer} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
