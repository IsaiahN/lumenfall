# PICO APK host for LUMENFALL

PICO OS 6 supports **WebXR** and the **WebSpatial SDK** alongside native PICO Spatial (Kotlin) and Unity. This folder scaffolds a minimal Android/Kotlin host that packages the built `dist/` web bundle into an installable APK for the PICO Space Pro headset and the official PICO Emulator.

## Build steps (on a machine with the PICO toolchain)

1. Install the official PICO CLI and run setup (installs PICO skills, SDKs, emulator):
   ```bash
   npm install -g @picoxr/pico-cli
   pico-cli setup
   ```
   Canonical setup prompt: https://picospaceprogram.com/setup/native-kotlin.md
   PICO developer console: https://developer.picoxr.com/

2. Build the web bundle:
   ```bash
   npm install && npm run build
   ```

3. Copy `dist/` into `pico/app/src/main/assets/web/` (the WebView loads `file:///android_asset/web/index.html`).

4. Open `pico/` in Android Studio (or run `./gradlew assembleDebug`), then install on the PICO Emulator / PICO Space Pro:
   ```bash
   ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

5. If the target WebView does not expose `navigator.xr`, wrap the same `dist/` bundle with the **PICO WebSpatial SDK** (`https://developer.picoxr.com/` → Web App) to upgrade the site into a full spatial WebXR app step by step, or host `dist/` over HTTPS and open it in the PICO Browser for judge testing.

## Notes
- `MainActivity.kt` enables hardware acceleration, DOM storage, fullscreen immersive mode, and file access for bundled assets.
- `dist/` uses relative `./assets` and `./music` paths (see `vite.config.js` `base: './'`), so the entire game works offline.
- The HTML HUD uses `dom-overlay` in `navigator.xr.requestSession` for in-headset visibility.
