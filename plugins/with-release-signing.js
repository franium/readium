// Signs release builds with the Play upload key when ANDROID_KEYSTORE_PATH is set.
// The keystore and its passwords only come from environment variables (GitHub secrets in CI),
// so nothing secret is ever committed. Without them, release builds keep the debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_CONFIG = `
        release {
            if (System.getenv('ANDROID_KEYSTORE_PATH')) {
                storeFile file(System.getenv('ANDROID_KEYSTORE_PATH'))
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }`;

const RELEASE_SIGNING_SELECTOR =
  "signingConfig System.getenv('ANDROID_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug";

function applyReleaseSigning(contents) {
  if (contents.includes("System.getenv('ANDROID_KEYSTORE_PATH')")) return contents;

  const withConfig = contents.replace(/signingConfigs\s*\{/, (match) => `${match}${RELEASE_SIGNING_CONFIG}`);
  const withSelector = withConfig.replace(
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
    `$1${RELEASE_SIGNING_SELECTOR}`,
  );

  if (withConfig === contents || withSelector === withConfig) {
    throw new Error('with-release-signing: android/app/build.gradle no longer matches the expected template.');
  }
  return withSelector;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = applyReleaseSigning(mod.modResults.contents);
    return mod;
  });
};
