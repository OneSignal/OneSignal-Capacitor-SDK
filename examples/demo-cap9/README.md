# demo-cap9

Capacitor 9 build of the [`demo`](../demo) app.

The UI is not duplicated: `src`, `assets` and `.env.example` are symlinks into `../demo`. `index.html` is a copy because Vite rejects a symlinked HTML entry. Edit the UI in `examples/demo`. `resolve.preserveSymlinks` (Vite) and `preserveSymlinks` (TypeScript) make imports resolve from this app's Capacitor 9 packages rather than `../demo/node_modules`.

The native projects are `examples/demo`'s, migrated with `cap migrate` plus these manual changes:

- Android: AGP 9.4.1, Gradle 9.8.2, compileSdk/targetSdk 37, minSdk 26, google-services 4.5.0 (`cap migrate` does not edit Kotlin DSL Gradle files).
- Android: removed the `capacitor-cordova-android-plugins` module from `settings.gradle.kts` and `app/build.gradle.kts`. Capacitor 9 only generates it when an app has Cordova plugins.
- iOS: kept the widget extension at iOS 16.2. `cap migrate` lowers every target to 16.0, which breaks the Live Activity widget.

When changing native code in `examples/demo`, mirror it here if it affects push.

## Running

Same as `examples/demo` (`vp run ios`, `vp run android`). Capacitor 9 needs Node 24+ and Xcode 27+.
