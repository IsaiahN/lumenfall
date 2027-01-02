# PICO APK host for LUMENFALL

[LUMENFALL_PICO.apk](../LUMENFALL_PICO.apk) is a ready to install debug signed APK for PICO OS 6. It works on PICO Space Pro, PICO 4 Ultra, and the official PICO Emulator. Package name is `com.isaiahnwu.lumenfall`. It bundles the entire `dist/` web build and all three CC0 MP3 tracks, so it needs no server.

The same APK is an immutable [GitHub release v1.0.0](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk).

## How it works

`MainActivity.kt` is a small Android WebView host. It uses `androidx.webkit.WebViewAssetLoader` to serve `assets/web/` from a secure virtual origin at `https://appassets.androidplatform.net/assets/web/index.html`. That gives WASM fetch, WebAudio, and `navigator.xr` a real HTTPS context while everything stays offline.

PICO OS 6 WebView supports the WebXR API. Tap **ENTER VR** in the HUD to take over Full Space with controller tracking and the `dom-overlay` HUD.

## Rebuild the APK

```powershell
# 1. One time setup on the build machine
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" i -g @picoxr/pico-cli
node "C:\Users\Admin\AppData\Roaming\npm\node_modules\@picoxr\pico-cli\dist\index.js" setup --region us --yes
# pico-cli setup installs JDK 21 at C:\Users\Admin\.pico\primer-cli\jdk\jdk-21.0.13.1+2

# 2. Build the web bundle and copy it into Android assets
node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" run build
Copy-Item dist\* pico\app\src\main\assets\web\ -Recurse -Force

# 3. Build the APK
$env:JAVA_HOME='C:\Users\Admin\.pico\primer-cli\jdk\jdk-21.0.13.1+2'
.\gradlew.bat assembleDebug --no-daemon
# output: pico\app\build\outputs\apk\debug\app-debug.apk
```

If `local.properties` is missing, create it with `sdk.dir=<path to your Android SDK>`.

## Playable browser build

The same `dist/` bundle is published at https://isaiahn.github.io/lumenfall/ from the `gh-pages` branch. The [pages workflow](../.github/workflows/pages.yml) rebuilds and pushes `dist/` to `gh-pages` on every push to `main`, so the browser build stays in sync automatically. If Actions is unavailable, copy `dist/` to a fresh `gh-pages` commit and force push that branch by hand.

## Install and test

```bash
adb install -r LUMENFALL_PICO.apk
# or: pico-cli app install LUMENFALL_PICO.apk
```

The official PICO Emulator supports WebXR and WebSpatial, but needs Windows hardware virtualization (Hyper-V or AEHD) turned on first.

## Links

- [LUMENFALL demo video](https://youtu.be/vfrUfBGhFFc)
- [Devpost page](https://devpost.com/software/lumenfall-qwl53a)
- [Full source repo](https://github.com/IsaiahN/lumenfall)
- [PICO setup prompt](https://picospaceprogram.com/setup/native-kotlin.md)
- [PICO developer console](https://developer.picoxr.com/)
