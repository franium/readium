// From Android 14 on, the system watches the memory of about one start in a hundred (GWP-ASan). When it
// notes who freed a block, it can run off the stack of Hermes and close the app as it opens:
// https://github.com/facebook/hermes/issues/1873. It only serves to find bugs in native code, and
// Readium has none of its own. Remove this once .maestro/cold-starts.sh passes without it.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

module.exports = function withoutGwpAsan(config) {
  return withAndroidManifest(config, (mod) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$['android:gwpAsanMode'] = 'never';
    return mod;
  });
};
