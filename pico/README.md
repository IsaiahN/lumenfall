# PICO APK host for LUMENFALL

`LUMENFALL_PICO.apk` (repo root) is a ready-to-install debug-signed APK for PICO OS 6
(PICO Space Pro / PICO 4 Ultra / official PICO Emulator), package `com.isaiahnwu.lumenfall`.
It bundles the entire `dist/` web build and all three CC0 MP3 tracks offline.

## How it works

`MainActivity.kt` is an Android WebView host using `androidx.webkit.WebViewAssetLoader`
to serve `assets/web/` from a secure virtual origin
`https://appassets.androidplatform.net/assets/web/index.html`. That origin gives WASM
`fetch()`, WebAudio and `navigator.xr` a proper HTTPS secure context with zero network
dependency. PICO OS 6 WebView supports WebXR; tap **ENTER VR** in the HUD to take over
Full Space with controller tracking and `dom-overlay` HUD.

## Rebuild the APK

```powershell
# 1. Prerequisites (once per machine)
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" i -g @picoxr/pico-cli
node "C:\Users\Admin\AppData\Roaming\npm\node_modules\@picoxr\pico-cli\dist\index.js" setup --region us --yes
# pico-cli setup installs JDK 21 at C:\Users\Admin\.pico\primer-cli\jdk\jdk-21.0.13.1+2

# 2. Build the web bundle and copy into Android assets
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" run build
Copy-Item dist\* pico\app\src\main\assets\web\ -Recurse -Force

# 3. Build the installable APK
$env:JAVA_HOME='C:\Users\Admin\.pico\primer-cli\jdk\jdk-21.0.13.1+2'
.\gradlew.bat assembleDebug --no-daemon
# output: pico\app\build\outputs\apk\debug\app-debug.apk
```

If `local.properties` is absent, create it with `sdk.dir=<path to Android SDK>`.

## Install & test

```bash
adb install -r LUMENFALL_PICO.apk
# or: pico-cli app install LUMENFALL_PICO.apk
```

The official PICO Emulator (`pico-cli emulator start --avd Pico_Emulator_6_3`) supports
WebXR/WebSpatial, but requires Windows hardware virtualization (Hyper-V or AEHD) to be
enabled on the host machine.

## References
- Canonical setup prompt: https://picospaceprogram.com/setup/native-kotlin.md
- PICO developer console: https://developer.picoxr.com/
- PICO Web runtime overview: Web App / Browser / WebView all support the WebXR API.
