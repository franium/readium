// The predictive back gesture, only from Android 16 on. Before it, some phones (seen on a OnePlus with
// Android 13) hand Back to the framework instead of React Native, and the app closes from any page.
// From Android 16 on, React Native registers its own callback, so Back always reaches it.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const NAME = 'readium_predictive_back';
const VALUES = { values: false, 'values-v36': true };

const resource = (value) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <bool name="${NAME}">${value}</bool>
</resources>
`;

module.exports = function withPredictiveBack(config) {
  config = withAndroidManifest(config, (mod) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$['android:enableOnBackInvokedCallback'] = `@bool/${NAME}`;
    return mod;
  });
  return withDangerousMod(config, [
    'android',
    (mod) => {
      for (const [folder, value] of Object.entries(VALUES)) {
        const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res', folder);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${NAME}.xml`), resource(value));
      }
      return mod;
    },
  ]);
};
