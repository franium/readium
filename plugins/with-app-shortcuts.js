// The shortcuts of a long press on Readium's icon: Escanear, Buscar and Anotar página. Each opens a
// readium:// link that the router already knows (/scan, /search, /note). Static shortcuts need an
// XML file, its strings and icons, and a meta-data on the main activity.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

// Brand colours, repeated from src/ui/palette.ts: the light primary container and its ink.
const BACKGROUND = '#DCE6DC';
const INK = '#14291F';

// 24dp glyphs (Material icons, Apache 2.0), drawn on a 48dp circle the launcher can mask.
const GLYPHS = {
  scan: 'M3,5h2v14H3zM7,5h1v14H7zM10,5h3v14h-3zM15,5h1v14h-1zM18,5h3v14h-3z',
  search:
    'M15.5,14h-0.79l-0.28,-0.27C15.41,12.59 16,11.11 16,9.5 16,5.91 13.09,3 9.5,3S3,5.91 3,9.5 5.91,16 9.5,16c1.61,0 3.09,-0.59 4.23,-1.57l0.27,0.28v0.79l5,4.99L20.49,19l-4.99,-5zM9.5,14C7.01,14 5,11.99 5,9.5S7.01,5 9.5,5 14,7.01 14,9.5 11.99,14 9.5,14z',
  note: 'M3,17.25V21h3.75L17.81,9.94l-3.75,-3.75L3,17.25zM20.71,7.04c0.39,-0.39 0.39,-1.02 0,-1.41l-2.34,-2.34c-0.39,-0.39 -1.02,-0.39 -1.41,0l-1.83,1.83 3.75,3.75 1.83,-1.83z',
};

const SHORTCUTS = [
  { id: 'scan', url: 'readium://scan', label: 'Escanear' },
  { id: 'search', url: 'readium://search', label: 'Buscar' },
  { id: 'note', url: 'readium://note', label: 'Anotar página' },
];

const icon = (glyph) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="${BACKGROUND}" android:pathData="M24,0a24,24 0 1,0 0.01,0z"/>
  <group android:translateX="12" android:translateY="12">
    <path android:fillColor="${INK}" android:pathData="${glyph}"/>
  </group>
</vector>
`;

function shortcutsXml(packageName) {
  const items = SHORTCUTS.map(
    (s) => `  <shortcut android:shortcutId="${s.id}" android:enabled="true"
      android:icon="@drawable/shortcut_${s.id}" android:shortcutShortLabel="@string/shortcut_${s.id}">
    <intent android:action="android.intent.action.VIEW" android:data="${s.url}"
        android:targetPackage="${packageName}" android:targetClass="${packageName}.MainActivity"/>
  </shortcut>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n${items}\n</shortcuts>\n`;
}

module.exports = function withAppShortcuts(config) {
  const packageName = config.android?.package;
  if (!packageName) throw new Error('with-app-shortcuts: android.package is missing from app.json.');

  config = withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    activity['meta-data'] = (activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
    activity['meta-data'].push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } });
    return mod;
  });

  return withDangerousMod(config, [
    'android',
    (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const folder of ['xml', 'drawable', 'values']) fs.mkdirSync(path.join(res, folder), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml/shortcuts.xml'), shortcutsXml(packageName));
      for (const s of SHORTCUTS) fs.writeFileSync(path.join(res, `drawable/shortcut_${s.id}.xml`), icon(GLYPHS[s.id]));
      const strings = SHORTCUTS.map((s) => `  <string name="shortcut_${s.id}">${s.label}</string>`).join('\n');
      fs.writeFileSync(path.join(res, 'values/shortcuts_strings.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${strings}\n</resources>\n`);
      return mod;
    },
  ]);
};
