# OneSignal Capacitor Demo

Reference app for the `@onesignal/capacitor-plugin`. Use it to exercise the SDK on a real device or simulator and to reproduce/debug issues against the local plugin sources at `../../`.

---

## Prerequisites

- Bun, Xcode (with a booted simulator), and Android Studio (with an emulator or attached device)
- `vp` (Vite+) on `PATH` — the demo uses it instead of running `bun`/`vite` directly. Install with:

  ```bash
  # macOS / Linux
  curl -fsSL https://vite.plus | bash

  # Windows (PowerShell)
  irm https://vite.plus/ps1 | iex
  ```

  See the [Vite+ install guide](https://viteplus.dev/guide/#install-vp) for other platforms.

- A OneSignal app id

Install the SDK's dependencies from the repository root, since setup builds and packs the plugin from there. The demo's own dependencies are installed by setup:

```bash
vp install
```

The demo uses a shared OneSignal app (`1154c350-e715-4b71-a58b-1b84b6745baa`) by default. To use your own app, or a REST API key to update or end live activities from inside the demo, copy `.env.example` to `.env` in this directory and fill it in:

```bash
cp .env.example .env
```

```env
VITE_ONESIGNAL_APP_ID=<your_app_id>
VITE_ONESIGNAL_API_KEY=<your_rest_api_key>
VITE_ONESIGNAL_ANDROID_CHANNEL_ID=
VITE_SHOW_JWT=false
```

The `VITE_*` values are built into the web bundle, so rerun setup after changing `.env`. An empty `VITE_ONESIGNAL_APP_ID` falls back to the default app. An empty `VITE_ONESIGNAL_ANDROID_CHANNEL_ID` falls back to a built-in default. Sending notifications from the demo doesn't need the API key. `VITE_SHOW_JWT` is reserved for the identity verification (JWT) UI and has no effect until the Capacitor SDK exposes the JWT APIs.

The OneSignal app needs FCM credentials for the `com.onesignal.example` Android package and APNs credentials for the `com.onesignal.example` bundle ID on iOS. On Android, build with `-PDEMO_BUNDLE_ID=<package>` to use a different package.

iOS builds use bundle ID `com.onesignal.example` and team `99SW8E36CT` by default, set in `ios/demo.xcconfig`. To sign with your own team, copy `ios/local.xcconfig.example` to `ios/local.xcconfig` (gitignored) and set `DEMO_BUNDLE_ID` and `DEMO_TEAM_ID`. The NSE, widget and app group IDs derive from `DEMO_BUNDLE_ID`. E2E builds pass `DEMO_BUNDLE_ID=com.onesignal.sdkdemo DEMO_TEAM_ID=DL8TF3X4K3` to xcodebuild and `-PDEMO_BUNDLE_ID=com.onesignal.sdkdemo` to Gradle.

Firebase Installation ID registration is off by default. To turn it on, add a `google-services.json` with a client for your Android package to `android/app/` (gitignored) and build with `-PFIREBASE_INSTALLATION_ID_ENABLED=true`. The E2E workflow does both, writing the file from the `APPIUM_GOOGLE_SERVICES_JSON` secret.

---

## Run modes

There are two ways to run the demo. Both rebuild the local plugin from `../../` first (via `setup.sh`), so any change you make to the plugin sources is picked up automatically.

| Script                                  | What it does                                                                             | When to use                                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `vp run android` / `vp run ios`         | Bundles the web app to `dist/`, syncs into the native project, installs and launches     | You only changed native (Kotlin/Swift) code, or you want the web bundle served from inside the app |
| `vp run dev:android` / `vp run dev:ios` | Same install, but the WebView loads from a Vite dev server with HMR + React Fast Refresh | You're iterating on TypeScript/React. Save a file and the WebView updates without a reinstall      |

Both modes prompt you to pick a device/simulator if more than one is running. Pass the number as an argument to skip the prompt, e.g. `vp run android 2`.

### Standard (non-dev)

```bash
vp run android
# or
vp run ios
```

The webview loads the prebuilt bundle from inside the app. JS edits require re-running the script. Native code changes always require this path (or a fresh `dev:*` run, which performs a sync).

### Dev (live reload)

```bash
vp run dev:android
# or
vp run dev:ios
```

What happens:

1. `setup.sh` rebuilds the plugin and installs it.
2. The script starts its own Vite dev server on the first free port from `5173` up, and prints the URL. To reuse a `vp run dev` you started in a separate terminal (for cleaner logs), set `REUSE_DEV_SERVER=1`.
3. Capacitor installs the app with `--live-reload --host localhost --port <port>`. On Android it also calls `adb reverse` so the device's `localhost` resolves to your machine.
4. Save a `.ts`/`.tsx` file → HMR pushes it into the WebView.

`Ctrl+C` tears down the Vite server only if the script started it. If you started Vite yourself, that one keeps running.

Notes:

- **Native changes still need a reinstall.** HMR only covers JS/CSS. Editing Kotlin/Swift means re-running `dev:*` (or `android` / `ios`).
- **JS plugin changes require restarting `dev:*`.** `setup.sh` rebuilds and reinstalls the plugin tarball, and also invalidates Vite's prebundle cache + kills any stale Vite on `:5173` so the new code is picked up. The next `dev:*` run starts Vite fresh.
- **Change the starting port** with `DEV_PORT=5174 vp run dev:android`.

---

## Other scripts

| Script                 | Purpose                                                                                                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp run setup`         | Build the plugin, pack it, install into the demo, `vp build`, `cap sync` (skipped when inputs are unchanged; Android only on non-macOS). Runs automatically before `android` / `ios` / `dev:android` / `dev:ios`. |
| `vp build`             | Build the web bundle into `dist/` only.                                                                                                                                                                           |
| `vp run clean:android` | Wipe Android build outputs (`android/app/build`, `.cxx`, `android/build`).                                                                                                                                        |
| `vp run clean:ios`     | Wipe iOS build outputs and SPM checkouts.                                                                                                                                                                         |

---

## Other demos

- [`demo-no-location`](../demo-no-location): app without the native location module
- [`demo-no-iam`](../demo-no-iam): app without the native in-app messages module
- [`demo-nx`](../demo-nx): Nx + pnpm monorepo repro
- [`demo-cap7`](../demo-cap7): minimal Capacitor 7 + Angular app
- [`demo-cap9`](../demo-cap9): Capacitor 9 build of this app (CI runs `02_push` against it)

---

## Troubleshooting

- **App stuck on splash (`dev:*`)** — the Vite dev server isn't reachable from the device. Confirm the dev server URL the script printed works in your host browser, then re-run `dev:*`. On a physical Android device, `adb reverse` (handled via `--forwardPorts`) requires `adb` to see the device as `device`, not `offline`.
- **`Invalid target ID` / device shows as `offline`** — `adb kill-server && adb start-server`, then re-run.
- **Plugin changes not showing up in the WebView** — kill the script with `Ctrl+C` and re-run `dev:*`. `setup.sh` will rebuild the plugin, drop `node_modules/.vite/`, and start Vite clean.
- **iOS WebView won't connect to Safari Web Inspector** — make sure the simulator is booted before running `dev:ios`. `webContentsDebuggingEnabled: true` is already set in `capacitor.config.ts`.
