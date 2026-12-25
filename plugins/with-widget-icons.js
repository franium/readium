// The two icons of the widget's week. A widget cannot use the app's icon font: it takes its pictures
// from Android's own drawables, by name. src/widgets/ReadingWidget.tsx gives them their colour.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

// Material icons, Apache 2.0.
const ICONS = {
  widget_check: 'M9,16.17L4.83,12l-1.42,1.41L9,19 21,7l-1.41,-1.41z',
  widget_book:
    'M21,5c-1.11,-0.35 -2.33,-0.5 -3.5,-0.5 -1.95,0 -4.05,0.4 -5.5,1.5 -1.45,-1.1 -3.55,-1.5 -5.5,-1.5S2.45,4.9 1,6v14.65c0,0.25 0.25,0.5 0.5,0.5 0.1,0 0.15,-0.05 0.25,-0.05C3.1,20.45 5.05,20 6.5,20c1.95,0 4.05,0.4 5.5,1.5 1.35,-0.85 3.8,-1.5 5.5,-1.5 1.65,0 3.35,0.3 4.75,1.05 0.1,0.05 0.15,0.05 0.25,0.05 0.25,0 0.5,-0.25 0.5,-0.5V6c-0.6,-0.45 -1.25,-0.75 -2,-1zM21,18.5c-1.1,-0.35 -2.3,-0.5 -3.5,-0.5 -1.7,0 -4.15,0.65 -5.5,1.5V8c1.35,-0.85 3.8,-1.5 5.5,-1.5 1.2,0 2.4,0.15 3.5,0.5v11.5z',
};

const drawable = (glyph) => `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
  <path android:fillColor="#FFFFFF" android:pathData="${glyph}"/>
</vector>
`;

module.exports = function withWidgetIcons(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/drawable');
      fs.mkdirSync(folder, { recursive: true });
      for (const [name, glyph] of Object.entries(ICONS)) fs.writeFileSync(path.join(folder, `${name}.xml`), drawable(glyph));
      return mod;
    },
  ]);
};
