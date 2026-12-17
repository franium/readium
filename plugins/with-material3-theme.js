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
  colorPrimary: ['calendar_primary', '#315345', '#A8C6AE'],
  colorOnPrimary: ['calendar_on_primary', '#F6F3EC', '#173225'],
  colorSurfaceContainerHigh: ['calendar_surface', '#E2DBCE', '#2A352E'],
  colorOnSurface: ['calendar_on_surface', '#292B27', '#EAE6DC'],
  colorOnSurfaceVariant: ['calendar_on_surface_variant', '#5A5A52', '#A9ADA6'],
  colorOutline: ['calendar_outline', '#7A786E', '#868C84'],
  colorOutlineVariant: ['calendar_outline_variant', '#CDC5B6', '#3F4A43'],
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
