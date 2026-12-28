import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { COOKIE_PATH } from '@/ui/Cookie'
import { Icon, type IconName } from '@/ui/Icon'
import { Text } from '@/ui/Text'
import { useTheme } from '@/ui/theme'
import type { Card, CardKind, CardShape as Shape } from './cards'

/** The silhouette of a kind: it tells kinds apart without the colour. */
export function ShapeView({ shape, size, color }: { shape: Shape; size: number; color: string }) {
  if (shape === 'circle') return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
  if (shape === 'arch') {
    const [top, bottom] = [size / 2, size / 5]
    return (
      <View
        style={{ width: size, height: size, borderTopLeftRadius: top, borderTopRightRadius: top, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom, backgroundColor: color }}
      />
    )
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {shape === 'cookie' ? (
        <Path d={COOKIE_PATH} fill={color} />
      ) : (
        [28, 72].flatMap((x) => [28, 72].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={28} fill={color} />)).concat(
          <Circle key="middle" cx={50} cy={50} r={20} fill={color} />,
        )
      )}
    </Svg>
  )
}

/** From this size on, the initial grows with the figure. */
const LARGE = 72

/** “La jerarquía” goes by its J. */
const ARTICLE = /^(el|la|los|las)\s+/i

const KIND_ICON: Record<string, IconName> = { person: 'person', place: 'location_on', event: 'bolt', idea: 'lightbulb' }

/** A kind by its shape, with a drawing of what it holds. */
export function KindFigure({ kind, size }: { kind: CardKind; size: number }) {
  const theme = useTheme()
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <ShapeView shape={kind.shape} size={size} color={theme.primaryContainer} />
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Icon name={KIND_ICON[kind.id] ?? 'category'} size={size / 2} color={theme.onPrimaryContainer} />
      </View>
    </View>
  )
}

/** A card as a small figure: its own colour, or its initial on the colour of its kind. */
export function CardFigure({ card, kind, size, selected = false }: { card: Card; kind: CardKind; size: number; selected?: boolean }) {
  const theme = useTheme()
  const own = kind.tiles ? card.color : undefined
  const [bg, fg] = selected
    ? [theme.primary, theme.onPrimary]
    : kind.shape === 'arch'
      ? [theme.tertiaryContainer, theme.onTertiaryContainer]
      : kind.shape === 'cookie'
        ? [theme.surfaceContainerHighest, theme.onSurface]
        : [theme.primaryContainer, theme.onPrimaryContainer]
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <ShapeView shape={kind.shape} size={size} color={own ?? bg} />
      {own ? null : (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text variant="titleMedium" color={fg} allowFontScaling={false} style={size >= LARGE && { fontSize: size * 0.42, lineHeight: size * 0.54 }}>
            {[...card.name.replace(ARTICLE, '')][0]?.toLocaleUpperCase('es')}
          </Text>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } })
