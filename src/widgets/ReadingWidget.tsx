import { Box, Column, Image, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, size, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { WidgetData } from './widget-data'

/**
 * The home screen widget. It is drawn by another JavaScript runtime, with the app closed: nothing
 * outside the function can be used but the components above, so the colours are repeated from
 * src/ui/palette.ts. Keep them in sync.
 */
function ReadingWidget(data: WidgetData, environment: WidgetEnvironment) {
  'widget'
  const own =
    environment.colorScheme === 'dark'
      ? { surface: '#1B1C19', text: '#E4E2DD', muted: '#C2C8C2', bar: '#B0CDBD', track: '#353531', button: '#233D31', onButton: '#B0CDBD', accent: '#FFB59C' }
      : { surface: '#F4F0E7', text: '#292B27', muted: '#5A5A52', bar: '#0D271C', track: '#E0D9CA', button: '#EFE2CD', onButton: '#3B2A17', accent: '#A23E18' }

  // White text on a deep tone of the cover, day and night (src/widgets/tint.ts).
  const [surface, muted, track, button, onButton] = (data.tint || '').split(',')
  const colors =
    surface && muted && track && button && onButton
      ? { surface, text: '#FFFFFF', muted, bar: '#FFFFFF', track, button, onButton, accent: '#FFFFFF' }
      : own

  // The widget may be drawn days after the app was last open: a streak holds until the day after its last day.
  const today = new Date()
  const key = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1, 12)
  const alive = data.streak > 0 && (data.lastDay === key(today) || data.lastDay === key(yesterday))
  const streak = alive ? (data.streak === 1 ? 'Racha de 1 día' : `Racha de ${data.streak} días`) : ''
  const readToday = data.lastDay === key(today)
  // Last year's goal says nothing in January.
  const goal = data.goal && data.goalYear === today.getFullYear() ? data.goal : ''
  const top = [streak, goal].filter((part) => part).join(' · ')

  return (
    <Box
      contentAlignment="centerStart"
      modifiers={[fillMaxSize(), background(colors.surface), cornerRadius(24), openURL(data.url), padding(16, 12, 16, 12)]}
    >
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        {data.cover ? (
          <Image source={{ uri: data.cover }} contentScale="crop" contentDescription={null} modifiers={[size(64, 96), cornerRadius(8)]} />
        ) : null}
        {data.cover ? <Spacer modifiers={[width(14)]} /> : null}
        <Column modifiers={[fillMaxWidth()]}>
          <Text color={streak ? colors.accent : colors.muted} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>
            {top || data.eyebrow}
          </Text>
          <Text color={colors.text} maxLines={2} style={{ fontSize: 16, fontWeight: 'bold' }}>
            {data.title}
          </Text>
          {data.progress >= 0 ? <Spacer modifiers={[height(6)]} /> : null}
          {data.progress >= 0 ? (
            <LinearProgressIndicator progress={data.progress} color={colors.bar} trackColor={colors.track} modifiers={[fillMaxWidth(), height(4)]} />
          ) : null}
          <Spacer modifiers={[height(4)]} />
          <Text color={colors.muted} maxLines={1} style={{ fontSize: 12 }}>
            {data.pages || data.author}
          </Text>
          {data.noteUrl || data.readUrl ? <Spacer modifiers={[height(6)]} /> : null}
          <Row verticalAlignment="center">
            {data.noteUrl ? (
              <Box modifiers={[background(colors.button), cornerRadius(16), openURL(data.noteUrl), padding(12, 7, 12, 7)]}>
                <Text color={colors.onButton} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>
                  Anotar
                </Text>
              </Box>
            ) : null}
            {data.noteUrl && data.readUrl ? <Spacer modifiers={[width(6)]} /> : null}
            {data.readUrl ? (
              // Once marked it only opens Readium: a stray tap must not take the day back.
              <Box modifiers={[background(readToday ? colors.track : colors.button), cornerRadius(16), openURL(readToday ? data.url : data.readUrl), padding(12, 7, 12, 7)]}>
                <Text color={readToday ? colors.text : colors.onButton} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>
                  {readToday ? 'Leído hoy' : 'He leído hoy'}
                </Text>
              </Box>
            ) : null}
          </Row>
        </Column>
      </Row>
    </Box>
  )
}

/** Before the app is opened for the first time. The name is the one in app.json. */
const EMPTY: WidgetData = {
  eyebrow: 'Readium',
  title: 'Tu lectura, a mano',
  author: 'Abre Readium para empezar',
  pages: '',
  progress: -1,
  cover: '',
  tint: '',
  url: 'readium://',
  noteUrl: '',
  streak: 0,
  lastDay: '',
  goal: '',
  goalYear: 0,
  readUrl: '',
}

export const readingWidget = createWidget('ReadingWidget', ReadingWidget, EMPTY)
