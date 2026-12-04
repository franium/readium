import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json. Google Play needs a higher versionCode on every upload,
 * so CI passes the GitHub run number through ANDROID_VERSION_CODE.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const versionCode = Number(process.env.ANDROID_VERSION_CODE ?? 1);

  return {
    ...config,
    name: config.name ?? 'Readium',
    slug: config.slug ?? 'readium',
    android: { ...config.android, versionCode },
    plugins: [...(config.plugins ?? []), './plugins/with-release-signing'],
  };
};
