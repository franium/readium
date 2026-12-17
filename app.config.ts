import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. Google Play needs a higher versionCode on every upload, so CI passes one
 * through ANDROID_VERSION_CODE; a version tag (v1.2.0) becomes the visible version via APP_VERSION.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const versionCode = Number(process.env.ANDROID_VERSION_CODE ?? 1);
  const version = process.env.APP_VERSION || config.version;

  return {
    ...config,
    name: config.name ?? 'Readium',
    slug: config.slug ?? 'readium',
    version,
    android: { ...config.android, versionCode },
    plugins: [...(config.plugins ?? []), './plugins/with-release-signing', './plugins/with-material3-theme'],
  };
};
