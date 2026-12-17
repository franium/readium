// The Material 3 date picker (src/ui/pickDate.ts) crashes the app unless the native theme inherits
// from Material 3; Expo's template uses AppCompat. The calendar and the clock of the reminder
// (src/library/reading-notifications.ts) get Readium's own colors, which mirror src/ui/palette.ts:
// keep both in sync.
const {
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
  AndroidConfig,
} = require('expo/config-plugins');

const APP_THEME = 'Theme.Material3.DayNight.NoActionBar';
const CALENDAR_THEME = 'ThemeOverlay.Readium.MaterialCalendar';
const CLOCK_THEME = 'ThemeOverlay.Readium.MaterialTimePicker';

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

// The clock paints more than the calendar: its dial, the chosen hour or minute, and the number under the hand.
const CLOCK_COLORS = {
  ...COLORS,
  colorPrimaryContainer: ['clock_primary_container', '#DCE6DC', '#233D31'],
  colorOnPrimaryContainer: ['clock_on_primary_container', '#14291F', '#E4E2DD'],
  colorSurface: ['clock_surface', '#FBF9F4', '#131411'],
  colorOnBackground: ['clock_on_background', '#292B27', '#E4E2DD'],
  colorSurfaceContainerHighest: ['clock_dial', '#E0D9CA', '#353531'],
};

// Attribute of the app's theme -> [its overlay, the one it extends, colors]
const OVERLAYS = {
  materialCalendarTheme: [CALENDAR_THEME, 'ThemeOverlay.Material3.MaterialCalendar', COLORS],
  materialTimePickerTheme: [CLOCK_THEME, 'ThemeOverlay.Material3.MaterialTimePicker', CLOCK_COLORS],
};

function assignColors(xml, index) {
  return Object.values(CLOCK_COLORS).reduce(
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
    ...(appTheme.item ?? []).filter((item) => !(item.$.name in OVERLAYS)),
    ...Object.entries(OVERLAYS).map(([name, [overlay]]) => ({ $: { name }, _: `@style/${overlay}` })),
  ];
  const names = Object.values(OVERLAYS).map(([overlay]) => overlay);
  xml.resources.style = [
    ...styles.filter((style) => !names.includes(style.$.name)),
    ...Object.values(OVERLAYS).map(([name, parent, colors]) => ({
      $: { name, parent },
      item: Object.entries(colors).map(([role, [color]]) => ({ $: { name: role }, _: `@color/${color}` })),
    })),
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
