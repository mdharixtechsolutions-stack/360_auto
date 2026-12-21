/**
 * Option B: Pure JavaScript Capacitor configuration wrapping the 360Auto React (.jsx) web build
 * (`dist/`) into an installable Android APK.
 */
const config = {
  appId: 'com.auto360.erp',
  appName: '360Auto ERP',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#F4F7FB',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    buildOptions: {
      releaseType: 'APK',
    },
  },
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#F4F7FB',
      showSpinner: false,
    },
  },
};

export default config;
