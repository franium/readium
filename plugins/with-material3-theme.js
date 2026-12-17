// The Material 3 date picker (src/ui/pickDate.ts) crashes the app unless the native theme inherits
// from Material 3; Expo's template uses AppCompat. The calendar gets Readium's own colors, which
// mirror src/ui/palette.ts: keep both in sync.
const {
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
  AndroidConfig,
} = require('expo/config-plugins');

const APP_THEME = 'Theme.Material3.DayNight.NoActionBar';
const CALENDAR_THEME = 'ThemeOverlay.Readium.MaterialCalendar';

// Material color role -> [color resource, light, dark]
const COLORS = {
  colorPrimary: ['calendar_primary', '#0D271C', '#B0CDBD'],
  colorOnPrimary: ['calendar_on_primary', '#FBF9F4', '#1B352A'],
  colorSurfaceContainerHigh: ['calendar_surface', '#E8E2D5', '#2A2A27'],
  colorOnSurface: ['calendar_on_surface', '#292B27', '#E4E2DD'],
  colorOnSurfaceVariant: ['calendar_on_surface_variant', '#5A5A52', '#C2C8C2'],
  colorOutline: ['calendar_outline', '#7A786E', '#8C928C'],
  colorOutlineVariant: ['calendar_outline_variant', '#D9D2C4', '#424844'],
};

function assignColors(xml, index) {
  return Object.values(COLORS).reduce(
    (result, color) => AndroidConfig.Colors.assignColorValue(result, { name: color[0], value: color[index] }),
    xml,
  );
}

function applyMaterial3(xml) {
  const styles = xml.resources.style ?? [];
  const appTheme = styles.find((style) => style.$.name === 'AppTheme');
  if (!appTheme) {
    throw new Error('with-material3-theme: styles.xml no longer defines AppTheme.');
  }
  appTheme.$.parent = APP_THEME;
  appTheme.item = [
    ...(appTheme.item ?? []).filter((item) => item.$.name !== 'materialCalendarTheme'),
    { $: { name: 'materialCalendarTheme' }, _: `@style/${CALENDAR_THEME}` },
  ];
  xml.resources.style = [
    ...styles.filter((style) => style.$.name !== CALENDAR_THEME),
    {
      $: { name: CALENDAR_THEME, parent: 'ThemeOverlay.Material3.MaterialCalendar' },
      item: Object.entries(COLORS).map(([role, [name]]) => ({ $: { name: role }, _: `@color/${name}` })),
    },
  ];
  return xml;
}

module.exports = function withMaterial3Theme(config) {
  config = withAndroidColors(config, (mod) => {
    mod.modResults = assignColors(mod.modResults, 1);
    return mod;
  });
  config = withAndroidColorsNight(config, (mod) => {
    mod.modResults = assignColors(mod.modResults, 2);
    return mod;
  });
  return withAndroidStyles(config, (mod) => {
    mod.modResults = applyMaterial3(mod.modResults);
    return mod;
  });
};
