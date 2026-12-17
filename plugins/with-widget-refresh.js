// expo-widgets never redraws a widget on its own (updatePeriodMillis="0"), so a broken streak would
// stay on the home screen until Readium is opened. This has Android redraw it every hour: the
// widget works out by itself whether the streak still holds.
// It edits a file that expo-widgets writes, so it goes BEFORE it in the plugins of app.json:
// Expo runs these steps from the last plugin to the first.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const HOUR_MS = 60 * 60 * 1000;

module.exports = function withWidgetRefresh(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      const files = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
      let changed = 0;
      for (const name of files) {
        const file = path.join(folder, name);
        const xml = fs.readFileSync(file, 'utf8');
        if (!xml.includes('<appwidget-provider')) continue;
        const next = xml.replace('android:updatePeriodMillis="0"', `android:updatePeriodMillis="${HOUR_MS}"`);
        if (next === xml) continue;
        fs.writeFileSync(file, next);
        changed += 1;
      }
      if (changed === 0) throw new Error('with-widget-refresh: found no widget from expo-widgets to refresh.');
      return mod;
    },
  ]);
};
