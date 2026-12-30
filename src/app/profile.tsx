import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { Avatar } from '@/library/Avatar'
import { formatDateTime, homeSummary, librarySince, readerStats, type Book } from '@/library/book'
import { isLongLoan, lentBooks } from '@/library/loans'
import { wishList } from '@/library/wish-list'
import { WishListShareSheet } from '@/library/WishListShare'
import { GoalDialog } from '@/library/GoalDialog'
import { bookCount } from '@/library/group'
import { masterpieces } from '@/library/masterpieces'
import { readingWeek } from '@/library/month'
import { useAppearance, useBooks, useGoal, useProfile, useSearchRatings, useSettings } from '@/library/LibraryProvider'
import { connectHardcover, disconnectHardcover, useHardcoverConnected } from '@/search/hardcover-auth'
import { pickReminderTime, requestReminderPermission } from '@/library/reading-notifications'
import { formatReminderTime, parseReminderTime, REMINDER_KEY } from '@/library/reminder'
import { driveStatus } from '@/transfer/drive-backup'
import { Button } from '@/ui/Button'
import { ChoiceDialog } from '@/ui/ChoiceDialog'
import { ConfirmDialog, Dialog, dialogActions } from '@/ui/Dialog'
import { Figure } from '@/ui/Figure'
import { haptic } from '@/ui/haptics'
import { Icon, type IconName } from '@/ui/Icon'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { ProgressBar } from '@/ui/ProgressBar'
import { useSnackbar } from '@/ui/Snackbar'
import { Switch } from '@/ui/Switch'
import { Text } from '@/ui/Text'
import { radius, spacing, tabular, useTheme } from '@/ui/theme'
import { TopBar } from '@/ui/TopBar'
import { useNow } from '@/ui/useNow'

const REPOSITORY = 'https://github.com/franium/readium'
const PRIVACY_POLICY = `${REPOSITORY}/blob/main/PRIVACY.md`

const APPEARANCES = [
  { value: 'auto', label: 'Según el sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
] as const

/** The reader's own place: who they are, what they have read, and how Readium is set up. */
export default function ProfileScreen() {
  const router = useRouter()
  const theme = useTheme()
  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y)
  })
  const books = useBooks()
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const drive = driveStatus(settings)
  const now = useNow()
  const lentList = useMemo(() => lentBooks(books), [books])
  const lent = lentList.length
  const wished = useMemo(() => wishList(books).length, [books])
  const longLent = lentList.filter((b) => b.lentTo && isLongLoan(b.lentTo.at, now)).length
  const quotes = useMemo(() => books.reduce((sum, book) => sum + (book.quotes?.length ?? 0), 0), [books])
  const best = masterpieces(books).length
  const { streak } = readingWeek(settings.readDays(), now)
  const [appearance, setAppearance] = useAppearance()
  const [searchRatings, setSearchRatings] = useSearchRatings()
  const [choosingTheme, setChoosingTheme] = useState(false)
  const [sharingWishes, setSharingWishes] = useState(false)

  return (
    <View style={[styles.flex, { backgroundColor: theme.surface }]}>
      <TopBar prominent title="Perfil" onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} scrollY={scrollY} />
      <Animated.ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
      >
        <Reader books={books} />
        <Figures books={books} />
        <GoalCard books={books} />

        <Section title="Mi lectura">
          <Row
            icon="history"
            label="Historial de lectura"
            detail="Los libros que has terminado"
            onPress={() => router.push('/history')}
          />
          <Row icon="bar_chart" label="Estadísticas" detail="Cómo lees, año a año" onPress={() => router.push('/stats')} />
          <Row icon="local_fire_department" label="Hábitos" detail={streak > 0 ? `Racha de ${streak === 1 ? '1 día' : `${streak} días`}` : 'Tu racha y tus metas de cada día'} onPress={() => router.push('/habits')} />
          {best > 0 ? (
            <Row icon="crown" label="Obras maestras" detail={best === 1 ? '1 libro por encima de sus 5 estrellas' : `${best} libros por encima de sus 5 estrellas`} onPress={() => router.push('/masterpieces')} />
          ) : null}
          {lent > 0 ? (
            <Row
              icon="book_2"
              label="Prestados"
              detail={`${lent === 1 ? '1 libro fuera de casa' : `${lent} libros fuera de casa`}${
                longLent === 0 ? '' : longLent === lent ? ', desde hace tiempo' : `, ${longLent} desde hace tiempo`
              }`}
              onPress={() => router.push('/lent')}
            />
          ) : null}
          {wished > 0 ? (
            <Row
              icon="redeem"
              label="Compartir lista de deseos"
              detail={wished === 1 ? '1 libro, para quien te pregunte qué regalarte' : `${wished} libros, para quien te pregunte qué regalarte`}
              onPress={() => setSharingWishes(true)}
            />
          ) : null}
          {sharingWishes ? <WishListShareSheet books={books} onClose={() => setSharingWishes(false)} /> : null}
          <Row
            icon="edit_note"
            label="Citas"
            detail={quotes === 0 ? 'Los pasajes que quieras recordar' : quotes === 1 ? '1 cita guardada' : `${quotes} citas guardadas`}
            onPress={() => router.push('/quotes')}
            last
          />
        </Section>

        <Section title="Ajustes">
          <Row
            icon="contrast"
            label="Tema"
            detail={APPEARANCES.find(({ value }) => value === appearance)?.label ?? ''}
            onPress={() => setChoosingTheme(true)}
          />
          <Row
            icon="palette"
            label="Widget con los colores del libro"
            detail="El fondo sale de la portada"
            checked={settings.widgetTint()}
            onPress={() => settings.setWidgetTint(!settings.widgetTint())}
          />
          <ReminderRow />
          <Row
            icon="local_fire_department"
            label="Celebraciones"
            detail="Tus rachas y tus días de muchas páginas"
            checked={settings.cheers()}
            onPress={() => settings.setCheers(!settings.cheers())}
            last
          />
          {choosingTheme ? (
            <ChoiceDialog
              title="Tema"
              options={APPEARANCES}
              value={appearance}
              onChange={setAppearance}
              onDismiss={() => setChoosingTheme(false)}
            />
          ) : null}
        </Section>

        <Section title="Valoraciones">
          <HardcoverRow />
          <Row
            icon="search"
            label="Valoraciones al buscar"
            detail="La nota de otros lectores en cada resultado"
            checked={searchRatings}
            onPress={() => setSearchRatings(!searchRatings)}
            last
          />
        </Section>

        <Section title="Datos y privacidad">
          <Row
            icon={drive.account && !drive.lastError && drive.foundAt === null ? 'cloud_upload' : 'cloud_off'}
            label="Copias de seguridad"
            detail={
              !drive.account
                ? 'Tus libros solo están en este teléfono'
                : drive.foundAt !== null
                  ? 'Hay una copia en Drive: elige qué hacer con ella'
                  : drive.lastError
                  ? 'La última copia no se pudo guardar'
                  : drive.lastBackupAt
                    ? `Google Drive, ${formatDateTime(drive.lastBackupAt)}`
                    : 'Google Drive conectado'
            }
            tone={!drive.account || drive.lastError !== null || drive.foundAt !== null ? 'warning' : undefined}
            onPress={() => router.push('/backup')}
          />
          <Row
            icon="import_export"
            label="Importar de Goodreads"
            detail="Estantes, puntuaciones y fechas"
            onPress={() => router.push('/goodreads-import')}
          />
          <Row icon="shield" label="Privacidad" detail="Qué guarda Readium y dónde" onPress={() => openPage(PRIVACY_POLICY)} />
          <Row
            icon="info"
            label="Acerca de Readium"
            detail={`Versión ${Constants.expoConfig?.version ?? '—'}`}
            onPress={() => openPage(REPOSITORY)}
            last
          />
        </Section>
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
    </View>
  )
}

/** The daily reminder: off until the reader picks an hour. */
function ReminderRow() {
  const settings = useSettings()
  useSyncExternalStore(settings.subscribe, settings.getVersion)
  const showSnackbar = useSnackbar()
  const [asking, setAsking] = useState(false)
  const time = parseReminderTime(settings.text(REMINDER_KEY))

  const choose = async () => {
    const picked = await pickReminderTime(time)
    if (!picked) return
    if (!(await requestReminderPermission())) {
      showSnackbar('Readium no tiene permiso para avisarte.', {
        label: 'Abrir ajustes',
        onPress: () => {
          Linking.openSettings().catch(() => {})
        },
      })
      return
    }
    settings.setText(REMINDER_KEY, formatReminderTime(picked))
  }

  return (
    <>
      <Row
        icon="notifications"
        label="Recordatorio"
        detail={time ? `Sobre las ${formatReminderTime(time)}, si ese día no has leído` : 'Un aviso al día para leer un rato'}
        tone={time ? 'active' : undefined}
        onPress={() => (time ? setAsking(true) : void choose())}
      />
      {asking ? (
        <Dialog
          title="Recordatorio"
          supporting="Solo avisa los días que aún no has marcado como leídos."
          onDismiss={() => setAsking(false)}
        >
          {(leave) => (
            <View style={dialogActions}>
              <Button
                label="Quitar"
                variant="text"
                onPress={() =>
                  leave(() => {
                    setAsking(false)
                    settings.clear(REMINDER_KEY)
                  })
                }
              />
              <Button
                label="Cambiar la hora"
                variant="text"
                onPress={() =>
                  leave(() => {
                    setAsking(false)
                    void choose()
                  })
                }
              />
            </View>
          )}
        </Dialog>
      ) : null}
    </>
  )
}

/** The optional Hardcover connection: switching it on opens its sign-in; off asks first, since coming back needs another one. */
function HardcoverRow() {
  const connected = useHardcoverConnected()
  const showSnackbar = useSnackbar()
  const [busy, setBusy] = useState<'connect' | 'disconnect' | null>(null)
  const [leaving, setLeaving] = useState(false)

  const connect = async () => {
    setBusy('connect')
    try {
      if (await connectHardcover()) {
        haptic.confirm()
        showSnackbar('Hardcover conectado.')
      }
    } catch (error) {
      if (__DEV__) console.warn('Hardcover sign-in failed:', error)
      showSnackbar('No se pudo conectar con Hardcover. Inténtalo de nuevo.')
    } finally {
      setBusy(null)
    }
  }

  const disconnect = async () => {
    setBusy('disconnect')
    try {
      await disconnectHardcover()
      showSnackbar('Hardcover desconectado.')
    } catch (error) {
      // The session is forgotten here even when Hardcover could not be told to end it.
      if (__DEV__) console.warn('Hardcover sign-out failed:', error)
      showSnackbar('Desconectado en este teléfono, pero no se pudo avisar a Hardcover.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <Row
        icon="star"
        label="Hardcover"
        detail={
          busy === 'connect'
            ? 'Conectando…'
            : busy === 'disconnect'
              ? 'Desconectando…'
              : 'Notas de su comunidad y libros que te faltan de cada serie'
        }
        checked={connected}
        onPress={() => {
          if (busy || connected === null) return
          if (connected) setLeaving(true)
          else void connect()
        }}
      />
      {leaving ? (
        <ConfirmDialog
          title="¿Desconectar Hardcover?"
          supporting="Dejarás de ver sus valoraciones. Para volver a activarlo tendrás que iniciar sesión otra vez."
          confirmLabel="Desconectar"
          onConfirm={() => {
            setLeaving(false)
            void disconnect()
          }}
          onDismiss={() => setLeaving(false)}
        />
      ) : null}
    </>
  )
}

function openPage(url: string) {
  WebBrowser.openBrowserAsync(url).catch(() => {})
}

/** Who reads here. Photo and name are optional. */
function Reader({ books }: { books: Book[] }) {
  const router = useRouter()
  const theme = useTheme()
  const { name } = useProfile()
  const since = useMemo(() => librarySince(books), [books])
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={name ? `${name}, editar perfil` : 'Editar perfil'}
      onPress={() => router.push('/edit-profile')}
      pressedScale={0.98}
      rippleColor={theme.ripple}
      style={styles.reader}
    >
      <Avatar size={72} />
      <View style={styles.flex}>
        <Text variant="headlineSmall" numberOfLines={2}>
          {name ?? 'Tu nombre'}
        </Text>
        {since ? (
          <Text variant="bodyMedium" color={theme.onSurfaceVariant}>
            {bookCount(books.length)} desde {since}
          </Text>
        ) : null}
      </View>
      <Icon name="edit" />
    </PressableScale>
  )
}

const NUMBER_FORMAT = new Intl.NumberFormat('es-ES', { useGrouping: true })

/** All-time reading. The year itself is told on Inicio. */
function Figures({ books }: { books: Book[] }) {
  const theme = useTheme()
  const { finished, pages, fiveStars } = useMemo(() => readerStats(books), [books])
  return (
    <View style={[styles.figures, { backgroundColor: theme.surfaceContainerLow }]}>
      <Figure value={NUMBER_FORMAT.format(finished)} label={finished === 1 ? 'libro leído' : 'libros leídos'} />
      <View style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
      <Figure value={NUMBER_FORMAT.format(pages)} label={pages === 1 ? 'página' : 'páginas'} />
      <View style={[styles.divider, { backgroundColor: theme.outlineVariant }]} />
      <Figure value={NUMBER_FORMAT.format(fiveStars)} label="con 5 estrellas" />
    </View>
  )
}

/** This year's goal. */
function GoalCard({ books }: { books: Book[] }) {
  const theme = useTheme()
  const now = useNow()
  const year = new Date(now).getFullYear()
  const read = useMemo(() => homeSummary(books, now).readThisYear, [books, now])
  const [goal] = useGoal(year)
  const [editing, setEditing] = useState(false)
  return (
    <View style={[styles.goal, { backgroundColor: theme.primaryContainer }]}>
      <View style={styles.goalHeader}>
        <Text variant="titleLarge" color={theme.onPrimaryContainer} accessibilityRole="header" style={styles.flex}>
          Objetivo {year}
        </Text>
        {goal !== null ? (
          <Text variant="titleLarge" color={theme.onPrimaryContainer} style={tabular}>
            {`${Math.round((read / goal) * 100)} %`}
          </Text>
        ) : null}
      </View>
      {goal !== null ? (
        <ProgressBar
          value={read / goal}
          label={`Meta de ${year}: ${read} de ${goal}`}
          trackColor={theme.inset}
          growIn
        />
      ) : null}
      <View style={styles.goalFooter}>
        <Text variant="bodyMedium" color={theme.onPrimaryContainer} style={styles.flex}>
          {goal !== null ? `${read} de ${goal} ${goal === 1 ? 'libro' : 'libros'}` : '¿Cuántos libros quieres leer este año?'}
        </Text>
        <Button label={goal !== null ? 'Cambiar meta' : 'Ponerme una meta'} variant="text" onPress={() => setEditing(true)} style={[styles.goalAction, { backgroundColor: theme.inset }]} />
      </View>
      {editing ? <GoalDialog year={year} onClose={() => setEditing(false)} /> : null}
    </View>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme()
  return (
    <View>
      <Text variant="titleLarge" accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: theme.surfaceContainerLow }]}>{children}</View>
    </View>
  )
}

/** A line of a group that opens something, or switches it when it has `checked`, parted from the next by a hairline. */
function Row({
  icon,
  label,
  detail,
  onPress,
  tone,
  checked,
  last = false,
}: {
  icon: IconName
  label: string
  detail: string
  onPress: () => void
  /** What the detail says is on and working, or asks for attention. */
  tone?: 'active' | 'warning'
  /** Null while it is still being read: the switch waits, rather than flipping on screen. */
  checked?: boolean | null
  last?: boolean
}) {
  const theme = useTheme()
  return (
    <PressableScale
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityState={checked === undefined ? undefined : { checked: checked ?? false, busy: checked === null }}
      accessibilityLabel={`${label}, ${detail}`}
      onPress={onPress}
      pressedScale={1}
      rippleColor={theme.ripple}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.outlineVariant }]}
    >
      <Icon name={icon} color={theme.primary} />
      <View style={styles.flex}>
        <Text variant="titleMedium">{label}</Text>
        <Text
          variant="bodyMedium"
          emphasized={tone === 'active'}
          color={tone === 'warning' ? theme.error : tone === 'active' ? theme.primary : theme.onSurfaceVariant}
        >
          {detail}
        </Text>
      </View>
      {checked === undefined ? <Icon name="chevron_right" /> : checked === null ? <View style={styles.switchSpace} /> : <Switch value={checked} />}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.xl },
  reader: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radius.card },
  divider: { width: StyleSheet.hairlineWidth },
  goal: { borderRadius: radius.card, padding: spacing.lg, gap: spacing.md },
  goalHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  goalFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  goalAction: { paddingHorizontal: spacing.gutter },
  sectionTitle: { paddingBottom: spacing.md },
  switchSpace: { width: 52, height: 32 },
  group: { borderRadius: radius.card, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 72,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
})
