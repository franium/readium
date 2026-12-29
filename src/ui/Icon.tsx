import { Text, type StyleProp, type TextStyle } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from './theme'

/**
 * Material Symbols (outlined) rendered through the variable font's ligatures.
 * The static font only ships outlines, so filled variants use the official fill1 SVG paths.
 */
export type IconName =
  | 'home'
  | 'search'
  | 'person'
  | 'edit'
  | 'add_a_photo'
  | 'category'
  | 'collections_bookmark'
  | 'history'
  | 'replay'
  | 'sync'
  | 'shield'
  | 'info'
  | 'book_2'
  | 'star'
  | 'bookmark'
  | 'bookmark_add'
  | 'bookmark_added'
  | 'arrow_back'
  | 'close'
  | 'delete'
  | 'check'
  | 'check_circle'
  | 'auto_stories'
  | 'schedule'
  | 'done_all'
  | 'cloud_off'
  | 'cloud_upload'
  | 'cloud_download'
  | 'error'
  | 'menu_book'
  | 'add'
  | 'chevron_left'
  | 'chevron_right'
  | 'calendar_month'
  | 'edit_calendar'
  | 'event_available'
  | 'import_export'
  | 'edit_note'
  | 'barcode_scanner'
  | 'flag'
  | 'sort'
  | 'arrow_drop_down'
  | 'save'
  | 'grid_view'
  | 'view_list'
  | 'swap_vert'
  | 'drag_handle'
  | 'contrast'
  | 'description'
  | 'notifications'
  | 'share'
  | 'redeem'
  | 'bar_chart'
  | 'timer'
  | 'palette'
  | 'pause'
  | 'play_arrow'
  | 'keyboard_arrow_down'
  | 'hub'
  | 'more_vert'
  | 'arrow_forward'
  | 'alternate_email'
  | 'location_on'
  | 'lightbulb'
  | 'bolt'
  | 'remove'
  | 'center_focus_strong'
  | 'local_fire_department'
  | 'crown'

/** Official Material Symbols fill1 paths (viewBox 0 -960 960 960). */
const FILLED_PATHS: Partial<Record<IconName, string>> = {
  star: 'm233-120 65-281L80-590l288-25 112-265 112 265 288 25-218 189 65 281-247-149-247 149Z',
  home: 'M160-120v-480l320-240 320 240v480H560v-280H400v280H160Z',
  // Its fill1 is the same drawing as its outline, so the weight 700 one stands out instead.
  search:
    'M795-93 526-361q-29 23-68.5 36T372-312q-115 0-195-80T97-585q0-113 80-193t194-80q113 0 192.5 80T643-585q0 45-12.5 83.5T593-429l270 268-68 68ZM371-406q75 0 126.5-52T549-585q0-75-51.5-127T371-764q-75 0-127.5 52T191-585q0 75 52.5 127T371-406Z',
  person:
    'M480-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47ZM160-160v-112q0-34 17.5-62.5T224-378q62-31 126-46.5T480-440q66 0 130 15.5T736-378q29 15 46.5 43.5T800-272v112H160Z',
  book_2:
    'M300-80q-58 0-99-41t-41-99v-520q0-58 41-99t99-41h500v600q-25 0-42.5 17.5T740-220q0 25 17.5 42.5T800-160v80H300Zm20-280h80v-440h-80v440Zm-20 200h373q-6-14-9.5-28.5T660-220q0-16 3-31t10-29H300q-26 0-43 17.5T240-220q0 26 17 43t43 17Z',
  check_circle:
    'm424-296 282-282-56-56-226 226-114-114-56 56 170 170Zm56 216q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Z',
  collections_bookmark:
    'M160-80q-33 0-56.5-23.5T80-160v-560h80v560h560v80H160Zm160-160q-33 0-56.5-23.5T240-320v-480q0-33 23.5-56.5T320-880h480q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H320Zm200-280 100-60 100 60v-280H520v280Z',
  crown:
    'M203-160v-60h554v60H203Zm-1-144-53-334q-5 2-9.5 2.5t-9.5.5q-21 0-35.5-14.5T80-685q0-21 14.5-36t35.5-15q21 0 36 15t15 36q0 8-2.5 16t-7.5 14l148 66 141-194q-14-6-22.5-18.5T429-830q0-21 15-35.5t36-14.5q21 0 36 14.5t15 35.5q0 16-8.5 28.5T500-783l141 194 148-66q-5-6-7.5-14t-2.5-16q0-21 15-36t35-15q21 0 36 15t15 36q0 21-15 35.5T829-635q-5 0-9-1t-9-3l-53 335H202Z',
  bookmark: 'M200-120v-640q0-33 23.5-56.5T280-840h400q33 0 56.5 23.5T760-760v640L480-240 200-120Z',
}

type Props = {
  name: IconName
  size?: number
  color?: string
  filled?: boolean
  style?: StyleProp<TextStyle>
  accessibilityLabel?: string
}

export function Icon({ name, size = 24, color, filled = false, style, accessibilityLabel }: Props) {
  const theme = useTheme()
  const iconColor = color ?? theme.onSurfaceVariant
  const filledPath = filled ? FILLED_PATHS[name] : undefined

  if (filledPath) {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 -960 960 960"
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
      >
        <Path d={filledPath} fill={iconColor} />
      </Svg>
    )
  }

  return (
    <Text
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
      allowFontScaling={false}
      style={[{ color: iconColor, fontFamily: 'MaterialSymbols_400Regular', fontSize: size, lineHeight: size }, style]}
    >
      {name}
    </Text>
  )
}
