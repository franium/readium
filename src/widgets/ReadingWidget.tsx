import { Box, Column, Image, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, clickable, cornerRadius, fillMaxSize, height, openURL, padding, size, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { WidgetData } from './widget-data'

/**
 * The home screen widget. It is drawn by another JavaScript runtime, with the app closed: nothing
 * outside the function can be used but the components above, so the colours are repeated from
 * src/ui/palette.ts. Keep them in sync. A day pressed changes the widget's own data at once, and
 * HomeWidget takes it to the settings when Readium runs.
 */
function ReadingWidget(data: WidgetData, environment: WidgetEnvironment) {
  'widget'
  const own =
    environment.colorScheme === 'dark'
      ? { surface: '#1B1C19', text: '#E4E2DD', muted: '#C2C8C2', bar: '#B0CDBD', track: '#353531', button: '#40331F', onButton: '#EBD9BC', accent: '#E8906C', tonal: '#2A2A27', onTonal: '#E4E2DD', read: '#233D31', onRead: '#D5EADD', today: '#B0CDBD', onToday: '#1B352A', ring: '#8C928C' }
      : { surface: '#F4F0E7', text: '#292B27', muted: '#5A5A52', bar: '#0D271C', track: '#E0D9CA', button: '#EFE2CD', onButton: '#3B2A17', accent: '#A23E18', tonal: '#EFE2CD', onTonal: '#3B2A17', read: '#DCE6DC', onRead: '#14291F', today: '#0D271C', onToday: '#FBF9F4', ring: '#7A786E' }

  // White text on a deep tone of the cover, day and night (src/widgets/tint.ts).
  const [surface, muted, track, button, onButton] = (data.tint || '').split(',')
  const colors =
    surface && muted && track && button && onButton
      ? { surface, text: '#FFFFFF', muted, bar: '#FFFFFF', track, button, onButton, accent: '#FFFFFF', tonal: track, onTonal: '#FFFFFF', read: button, onRead: onButton, today: '#FFFFFF', onToday: surface, ring: muted }
      : own

  // The widget may be drawn days after the app was last open, so the week and the streak are worked out here.
  const now = new Date()
  // Noon, so a change of hour never moves the day.
  const dayAt = (offset: number) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }
  const read = (data.days || '').split(',').filter((day) => day)
  const today = dayAt(0)
  const readToday = read.includes(today)
  let streak = 0
  for (let ago = readToday ? 0 : 1; ; ago += 1) {
    const day = dayAt(-ago)
    if (day < (data.since || '')) {
      streak += data.before || 0
      break
    }
    if (!read.includes(day)) break
    streak += 1
  }
  // The target carries the day: pressed just after midnight, it still marks the one on show.
  const toggle = (day: string) => {
    const press = () => {
      const on = !read.includes(day)
      const others = (data.marks || '').split(',').filter((mark) => mark && !mark.startsWith(day))
      return {
        days: (on ? [...read, day].sort() : read.filter((other) => other !== day)).join(),
        marks: [...others, `${day}:${on ? 1 : 0}`].join(),
      }
    }
    return { ...clickable(press), target: day }
  }

  // Last year's goal says nothing in January.
  const goal = data.goal && data.goalYear === now.getFullYear() ? data.goal : ''
  const top = [streak === 0 ? '' : streak === 1 ? 'Racha de 1 día' : `Racha de ${streak} días`, goal].filter((part) => part).join(' · ')

  // Rows and columns do not share out the space on their own here, so it is measured.
  const inner = (environment.width || 320) - 32
  const space = environment.height || 180
  const roomy = space >= 226
  const buttons = space >= 180
  const tight = space < 126
  const coverHeight = roomy ? 96 : buttons ? 64 : tight ? 40 : 54
  const coverWidth = data.cover ? Math.round((coverHeight * 2) / 3) : 0
  const gap = tight ? 6 : roomy ? 10 : 8
  const pill = data.noteUrl && !buttons ? 74 : 0
  const cell = Math.floor(inner / 7)
  const circle = Math.min(roomy ? 30 : 26, cell - 4)

  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxSize(), background(colors.surface), cornerRadius(24), openURL(data.url), padding(16, tight ? 8 : 10, 16, tight ? 8 : 10)]}
    >
      <Column modifiers={[width(inner)]}>
        <Row verticalAlignment="center">
          {data.cover ? (
            <Image source={{ uri: data.cover }} contentScale="crop" contentDescription={null} modifiers={[size(coverWidth, coverHeight), cornerRadius(tight ? 4 : 6)]} />
          ) : null}
          {data.cover ? <Spacer modifiers={[width(12)]} /> : null}
          <Column modifiers={[width(inner - coverWidth - (data.cover ? 12 : 0) - pill)]}>
            {tight ? null : (
              <Text color={streak ? colors.accent : colors.muted} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>
                {top || data.eyebrow}
              </Text>
            )}
            <Text color={colors.text} maxLines={roomy ? 2 : 1} style={{ fontSize: buttons ? 16 : 15, fontWeight: 'bold' }}>
              {data.title}
            </Text>
            {data.progress >= 0 && buttons ? <Spacer modifiers={[height(4)]} /> : null}
            {data.progress >= 0 && buttons ? (
              <LinearProgressIndicator progress={data.progress} color={colors.bar} trackColor={colors.track} modifiers={[width(inner - coverWidth - (data.cover ? 12 : 0)), height(4)]} />
            ) : null}
            {data.progress >= 0 && buttons ? <Spacer modifiers={[height(3)]} /> : null}
            <Text color={colors.muted} maxLines={1} style={{ fontSize: 12 }}>
              {data.pages || data.author}
            </Text>
          </Column>
          {pill ? <Spacer modifiers={[width(8)]} /> : null}
          {pill ? (
            <Box contentAlignment="center" modifiers={[size(pill - 8, 32), background(colors.button), cornerRadius(16), openURL(data.noteUrl)]}>
              <Text color={colors.onButton} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>
                Anotar
              </Text>
            </Box>
          ) : null}
        </Row>
        <Spacer modifiers={[height(gap)]} />
        <Row>
          {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((letter, index) => {
            const offset = index - ((now.getDay() + 6) % 7)
            const day = dayAt(offset)
            const done = read.includes(day)
            const name = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][index]
            return (
              <Column key={letter} horizontalAlignment="center" modifiers={offset > 0 ? [width(cell)] : [width(cell), toggle(day)]}>
                <Text color={offset === 0 ? colors.today : colors.muted} maxLines={1} style={{ fontSize: 11, fontWeight: offset === 0 ? 'bold' : 'normal' }}>
                  {letter}
                </Text>
                <Spacer modifiers={[height(2)]} />
                <Box
                  contentAlignment="center"
                  modifiers={[size(circle, circle), background(offset === 0 ? colors.today : done ? colors.read : offset > 0 ? colors.track : colors.ring), cornerRadius(circle / 2)]}
                >
                  {done ? (
                    <Image source={{ uri: 'widget_check' }} tint={offset === 0 ? colors.onToday : colors.onRead} contentDescription={`${name}, leído`} modifiers={[size(16, 16)]} />
                  ) : offset <= 0 ? (
                    // There are no borders here: a circle inside another leaves the ring.
                    <Box contentAlignment="center" modifiers={[size(circle - 4, circle - 4), background(colors.surface), cornerRadius(circle / 2 - 2)]}>
                      {offset === 0 ? (
                        <Image source={{ uri: 'widget_book' }} tint={colors.today} contentDescription={`${name}, hoy, sin marcar`} modifiers={[size(15, 15)]} />
                      ) : null}
                    </Box>
                  ) : null}
                </Box>
              </Column>
            )
          })}
        </Row>
        {buttons ? <Spacer modifiers={[height(gap)]} /> : null}
        {buttons ? (
          <Row verticalAlignment="center">
            <Box contentAlignment="center" modifiers={[size(data.noteUrl ? inner - 88 : inner, 32), background(readToday ? colors.read : colors.tonal), cornerRadius(16), toggle(today)]}>
              <Text color={readToday ? colors.onRead : colors.onTonal} maxLines={1} style={{ fontSize: 13, fontWeight: '500' }}>
                {readToday ? 'Lectura de hoy registrada' : 'He leído hoy'}
              </Text>
            </Box>
            {data.noteUrl ? <Spacer modifiers={[width(8)]} /> : null}
            {data.noteUrl ? (
              <Box contentAlignment="center" modifiers={[size(80, 32), background(colors.button), cornerRadius(16), openURL(data.noteUrl)]}>
                <Text color={colors.onButton} maxLines={1} style={{ fontSize: 13, fontWeight: '500' }}>
                  Anotar
                </Text>
              </Box>
            ) : null}
          </Row>
        ) : null}
      </Column>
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
  days: '',
  since: '',
  before: 0,
  marks: '',
  goal: '',
  goalYear: 0,
}

export const readingWidget = createWidget('ReadingWidget', ReadingWidget, EMPTY)
