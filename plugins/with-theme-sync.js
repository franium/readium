// React Native keeps the light or dark theme in memory, and only renews it when Android tells the
// activity that its configuration changed. Android does not always do so: when it creates the
// activity again (it was gone from memory, or something else changed along with the theme), the new
// one starts with the new theme and nobody is told, so Readium stayed in the old colours until it
// was closed for good. This has the activity check it whenever it comes to the front, gets the
// focus back (the quick settings) or the app itself hears of a change.
const { withMainActivity } = require('expo/config-plugins');

const ANCHOR = '  /**\n   * Returns the name of the main component registered from JavaScript.';
const CREATED = 'super.onCreate(null)';

const MEMBERS = `  private val appConfiguration = object : ComponentCallbacks {
    // Posted, so that the activity has its own by then.
    override fun onConfigurationChanged(newConfig: Configuration) {
      window.decorView.post { syncTheme() }
    }

    override fun onLowMemory() {}
  }

  /** Tells React Native the theme on show; it only passes it on when it is another one. */
  private fun syncTheme() {
    if (isFinishing || isDestroyed) return
    // A theme chosen in Readium does not change with the system's.
    val chosen = AppCompatDelegate.getDefaultNightMode()
    if (chosen == AppCompatDelegate.MODE_NIGHT_YES || chosen == AppCompatDelegate.MODE_NIGHT_NO) return
    delegate.applyDayNight()
    (application as ReactApplication).reactHost?.onConfigurationChanged(this)
  }

  override fun onResume() {
    super.onResume()
    syncTheme()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) syncTheme()
  }

  override fun onDestroy() {
    application.unregisterComponentCallbacks(appConfiguration)
    super.onDestroy()
  }

`;

const IMPORTS = ['android.content.ComponentCallbacks', 'android.content.res.Configuration', 'androidx.appcompat.app.AppCompatDelegate', 'com.facebook.react.ReactApplication'];

module.exports = function withThemeSync(config) {
  return withMainActivity(config, (mod) => {
    let code = mod.modResults.contents;
    if (code.includes('syncTheme()')) return mod;
    for (const anchor of [ANCHOR, CREATED, 'import android.os.Bundle\n']) {
      if (!code.includes(anchor)) throw new Error(`with-theme-sync: MainActivity.kt no longer has ${JSON.stringify(anchor)}.`);
    }
    const missing = IMPORTS.filter((name) => !code.includes(`import ${name}\n`)).map((name) => `import ${name}\n`);
    code = code.replace('import android.os.Bundle\n', `import android.os.Bundle\n${missing.join('')}`);
    code = code.replace(CREATED, `${CREATED}\n    application.registerComponentCallbacks(appConfiguration)`);
    mod.modResults.contents = code.replace(ANCHOR, MEMBERS + ANCHOR);
    return mod;
  });
};
