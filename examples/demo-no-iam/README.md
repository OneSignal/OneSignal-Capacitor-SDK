# OneSignal Capacitor No-IAM Demo

This lightweight runnable example shows the native build flag for apps that use OneSignal push, but do not use `OneSignal.InAppMessages`.

Run it with:

```sh
vp run ios
vp run android
```

## Setup

The demo uses the shared OneSignal demo app (`1154c350-e715-4b71-a58b-1b84b6745baa`) by default. To use your own app, copy `.env.example` to `.env` and set `VITE_ONESIGNAL_APP_ID`:

```sh
cp .env.example .env
```

The `setup` script exports `ONESIGNAL_DISABLE_IN_APP_MESSAGES=true` before packing the local plugin and running Capacitor sync, so Android Gradle and iOS Swift Package Manager resolve OneSignal without the in-app messages module.

If you run `vpx cap sync`, Xcode, Swift Package Manager, Android Studio, or `./gradlew` manually, set `ONESIGNAL_DISABLE_IN_APP_MESSAGES=true` in that environment too.

## App Code

`src/App.tsx` initializes OneSignal, requests notification permission, and sends a test notification without calling the `OneSignal.InAppMessages` namespace during normal app flow. The optional test button calls the trigger and pause APIs to confirm the no-IAM bridge resolves safely; `getPaused()` resolves `false`.
