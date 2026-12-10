import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.onesignal.example',
  appName: 'OneSignal Cap9 Demo',
  webDir: 'dist',
  loggingBehavior: 'debug',
  ios: {
    // Documented OneSignal setup. Otherwise Capacitor's NotificationRouter
    // becomes the notification delegate and suppresses foreground display.
    handleApplicationNotifications: false,
    // Force WKWebView.isInspectable = true so Appium's XCUITest driver can
    // enumerate the WebView context in Release builds on iOS 16.4+. Without
    // this, Capacitor's bridge leaves isInspectable=false in Release and
    // getContexts() returns only NATIVE_APP, so Appium times out waiting for
    // the WebView. Test-only convenience for the demo app.
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    // MainActivity draws the page behind the system bars and sets the safe-area
    // variables itself; SystemBars would otherwise pad the window on WebView < 140.
    SystemBars: {
      insetsHandling: 'disable',
    },
    SplashScreen: {
      launchShowDuration: 2000,
      // Hide the splash manually so we can ensure native permission dialogs
      // (e.g. push on Android 13+) don't appear behind/over the splash.
      launchAutoHide: false,
      backgroundColor: '#ffffff',
      showSpinner: false,
    },
  },
};

export default config;
