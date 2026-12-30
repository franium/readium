import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated'
import { Avatar } from '@/library/Avatar'
import { formatDateTime, librarySince, readerStats, type Book } from '@/library/book'
import { isLongLoan, lentBooks } from '@/library/loans'
import { wishList } from '@/library/wish-list'
import { WishListShareSheet } from '@/library/WishListShare'
import { bookCount } from '@/library/group'
import { masterpieces } from '@/library/masterpieces'
import { readingWeek } from '@/library/month'
import { useAppearance, useBooks, useProfile, useSearchRatings, useSettings } from '@/library/LibraryProvider'
import { connectHardcover, disconnectHardcover, useHardcoverConnected } from '@/search/hardcover-auth'
import { driveStatus } from '@/transfer/drive-backup'
import { ChoiceDialog } from '@/ui/ChoiceDialog'
import { ConfirmDialog } from '@/ui/Dialog'
import { Figure } from '@/ui/Figure'
import { haptic } from '@/ui/haptics'
import { Icon } from '@/ui/Icon'
import { PageNavigationBar } from '@/ui/NavigationBar'
import { PressableScale } from '@/ui/PressableScale'
import { SettingRow, SettingsGroup } from '@/ui/SettingRow'
import { useSnackbar } from '@/ui/Snackbar'
import { Text } from '@/ui/Text'
import { radius, spacing, useTheme } from '@/ui/theme'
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

        <SettingsGroup title="Cómo leo">
          <SettingRow
            icon="history"
            label="Historial de lectura"
            detail="Los libros que has terminado"
            onPress={() => router.push('/history')}
          />
          <SettingRow icon="bar_chart" label="Estadísticas" detail="Cómo lees, año a año" onPress={() => router.push('/stats')} />
          <SettingRow
            icon="local_fire_department"
            label="Hábitos"
            detail={streak > 0 ? `Racha de ${streak === 1 ? '1 día' : `${streak} días`}, metas y avisos` : 'Tu racha, tus metas y tus avisos'}
            onPress={() => router.push('/habits')}
            last
          />
        </SettingsGroup>

        <SettingsGroup title="Mis libros">
          {best > 0 ? (
            <SettingRow icon="crown" label="Obras maestras" detail={best === 1 ? '1 libro por encima de sus 5 estrellas' : `${best} libros por encima de sus 5 estrellas`} onPress={() => router.push('/masterpieces')} />
          ) : null}
          {lent > 0 ? (
            <SettingRow
              icon="book_2"
              label="Prestados"
              detail={`${lent === 1 ? '1 libro fuera de casa' : `${lent} libros fuera de casa`}${
                longLent === 0 ? '' : longLent === lent ? ', desde hace tiempo' : `, ${longLent} desde hace tiempo`
              }`}
              onPress={() => router.push('/lent')}
            />
          ) : null}
          {wished > 0 ? (
            <SettingRow
              icon="redeem"
              label="Compartir lista de deseos"
              detail={wished === 1 ? '1 libro, para quien te pregunte qué regalarte' : `${wished} libros, para quien te pregunte qué regalarte`}
              onPress={() => setSharingWishes(true)}
            />
          ) : null}
          {sharingWishes ? <WishListShareSheet books={books} onClose={() => setSharingWishes(false)} /> : null}
          <SettingRow
            icon="edit_note"
            label="Citas"
            detail={quotes === 0 ? 'Los pasajes que quieras recordar' : quotes === 1 ? '1 cita guardada' : `${quotes} citas guardadas`}
            onPress={() => router.push('/quotes')}
            last
          />
        </SettingsGroup>

        <SettingsGroup title="Apariencia">
          <SettingRow
            icon="contrast"
            label="Tema"
            detail={APPEARANCES.find(({ value }) => value === appearance)?.label ?? ''}
            onPress={() => setChoosingTheme(true)}
          />
          <SettingRow
            icon="palette"
            label="Widget con los colores del libro"
            detail="El fondo sale de la portada"
            checked={settings.widgetTint()}
            onPress={() => settings.setWidgetTint(!settings.widgetTint())}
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
        </SettingsGroup>

        <SettingsGroup title="Valoraciones">
          <HardcoverRow />
          <SettingRow
            icon="search"
            label="Valoraciones al buscar"
            detail="La nota de otros lectores en cada resultado"
            checked={searchRatings}
            onPress={() => setSearchRatings(!searchRatings)}
            last
          />
        </SettingsGroup>

        <SettingsGroup title="Datos y privacidad">
          <SettingRow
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
          <SettingRow
            icon="import_export"
            label="Importar de Goodreads"
            detail="Estantes, puntuaciones y fechas"
            onPress={() => router.push('/goodreads-import')}
          />
          <SettingRow icon="shield" label="Privacidad" detail="Qué guarda Readium y dónde" onPress={() => openPage(PRIVACY_POLICY)} />
          <SettingRow
            icon="info"
            label="Acerca de Readium"
            detail={`Versión ${Constants.expoConfig?.version ?? '—'}`}
            onPress={() => openPage(REPOSITORY)}
            last
          />
        </SettingsGroup>
      </Animated.ScrollView>
      <PageNavigationBar active="index" />
    </View>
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
      <SettingRow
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, paddingBottom: spacing.xxl, gap: spacing.xl },
  reader: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  figures: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radius.card },
  divider: { width: StyleSheet.hairlineWidth },
})
