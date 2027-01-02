# LUMENFALL submission notes

[Play in browser](https://isaiahn.github.io/lumenfall/) · [Devpost page](https://devpost.com/software/lumenfall-qwl53a) · [Demo video](https://youtu.be/DOtBmZedggA) · [Public repo](https://github.com/IsaiahN/lumenfall) · [Installable APK](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk)

**Competition:** [Build with AI, PICO Space Program](https://pico-space-program.devpost.com/)

**Track:** Best Android Track Submission. The game runs as a PICO OS 6 WebXR app inside an offline Android WebView host.

**Optional categories:** Best Use of Agentic Workflow, Best Use of Frontier Models.

## What we submitted

1. Public repo at [github.com/IsaiahN/lumenfall](https://github.com/IsaiahN/lumenfall), MIT license.
2. Installable APK at [LUMENFALL_PICO.apk](LUMENFALL_PICO.apk) and as an immutable [GitHub release v1.0.0](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk). It's debug signed, offline, package `com.isaiahnwu.lumenfall`, minSdk 32, targetSdk 35. Build steps are in [pico/README.md](pico/README.md).
3. Public YouTube demo, 2:51, at [youtu.be/DOtBmZedggA](https://youtu.be/DOtBmZedggA). A local mirror is in [LUMENFALL_DEMO.mp4](LUMENFALL_DEMO.mp4).
4. Written Devpost description at [devpost.com/software/lumenfall-qwl53a](https://devpost.com/software/lumenfall-qwl53a), plus testing instructions and the AI tools disclosure.

## Elevator pitch

A PICO VR voxel physics puzzle game about triangulation. Bind three Ground Anchors and bring the courier home.

## About the project

### What the game is

LUMENFALL is a PICO VR voxel physics puzzle game about triangulation. You bind three Ground Anchors into a triangle, settle the ground, and bring a small red courier home.

Each survey hands you a quiet architectural diorama and a few instruments. You sweep the Lumen beam to wake the blocks you want to move, leave other blocks frozen in place as walls, weld or brace them together, import special atoms from outside the room, and scan for the first broken link. The goal is always the same: close the triangle and deliver the courier.

> *Three anchors hold the verdict. **Everything else is setup.***

It's a VR game first. Install the APK on PICO OS 6, tap ENTER VR, and use the right controller trigger to aim. It also runs in a desktop browser.

### How you play

There are six surveys, and each one hands you a new idea.

- **Survey 01, First Light.** Shine on a frozen bridge and let gravity do the rest.
- **Survey 02, The Bond.** Weld three beams together. Same voxels, different bond, different thing.
- **Survey 03, Import.** Bring an Anchorstone atom in from a side pedestal and bond it to both planks. You can't make one from nothing.
- **Survey 04, Gradient.** Wake a heavy slate block to tip the lane. A difference is something you can spend.
- **Survey 05, The Ground.** Two glass decoys agree with each other. Neither one holds. Build toward the crimson triangle.
- **Survey 06, Round Trip.** Scan the leftovers, import a Keystone, close the brace, and deliver the courier.

Then there's the Solstice Sandbox, where you can knock a whole courtyard apart and watch the pieces tumble.

You get six tools: Lumen (1), Import (2), Bond (3), Pulse (4), Scan (5), and Phase (6). Hold the left mouse button or the right PICO controller to shine. Press F for a pulse, Space to freeze, Z to undo, M for music, R to reset, and N to move on.

BITS and ACTIONS stay separate. BITS count what you describe. ACTIONS count what you test. We save your best on both lines, so you never have to trade one for the other.

### Where the rules came from

The rules come from the [Tether figures](https://github.com/IsaiahN/tether/tree/general-agent/figures/svg). Figure 2 says three anchors can't be persuaded. Figure 6 says special atoms have to be imported. Figure 12 says a bond changes the thing even when the voxels stay the same. Figure 13 lists six things every slot has to keep true. Figure 1 keeps the leftovers per slot instead of lumping them together. Figure 7 tracks tools that go stale. Figure 3 names the first broken link. Figure 14 gives six ways to read the result.

Static stone never counts as a Ground Anchor. A live, ground connected cluster has to settle it. That one rule kept the puzzle honest, and it killed more than one easy shortcut while we were building. The [WATSON](https://github.com/IsaiahN/watson-gpt) system holds the bigger picture behind those figures.

### Where the inspiration came from

- **Local time.** Justin Ankrom's "time only moves wherever I shine my flashlight" and the r/accelerate thread. We took that tech demo and gave it goals, budgets, failure states, and six surveys.
- **Voxel destruction.** Niel (@nieltenghu) and [Solstice Metropolis](https://solstice-metropolis.pages.dev/). Three.js rendering, Box3D by Erin Catto, a custom solver, and tactile architectural demolition.
- **Material and light.** Tykra (@ty_kra_lab) for terracotta plaster and glazed tile, and Klaus (@askKlaus) for the ambition bar on pure code WebGL worlds.
- **Spatial clarity.** Daedalus on Meta Quest, with three glowing triangle gates and a crimson, charcoal, and white look.

### How we built it

We built this with frontier chat models inside OpenCode, one hourly run at a time. We read the [competition rules](https://pico-space-program.devpost.com/), the PICO developer docs, a handful of X and YouTube demos, and the Tether drawings. Then we wrote the scene, the canvas textures, the Box3D wrapper, the local time solver, the HUD, the VR controller input, and the Android host.

Two small agent rooms ran alongside the main build. One picked the CC0 music. One studied why other voxel games feel good to play. Every survey was played through to a win in real Chrome before we called it done.

There are no outside images. Every wall and tile is drawn on a canvas in code. Every sound effect is made in WebAudio. The three ambient tracks are CC0 1.0 by Tsorthan Grove from [nullrights.com](https://nullrights.com/), and the full list is in [CREDITS_MUSIC.md](CREDITS_MUSIC.md).

The app runs offline. The Android host uses WebViewAssetLoader to serve the game from a secure local origin, so WASM, audio, and WebXR work with no server. The build steps are in [pico/README.md](pico/README.md).

### What comes next

We'd like to add production and clamp bonds as real puzzle verbs. We'd also like a level designer that proposes new layouts and checks them against the six rules. Someday we'd love two player co op, with one player holding the clock while the other builds in the light.

### Try it

> ***Watch the [demo video](https://youtu.be/DOtBmZedggA). Download the [installable APK](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk). Open the [public repo](https://github.com/IsaiahN/lumenfall) if you want to read the solver.***

## Testing instructions

Desktop: run `npm install && npm run dev`, then open `http://127.0.0.1:5173/`. Hold the left mouse button to shine. Use 1 through 6 to switch tools, F for a pulse, Space to freeze, Z to undo, M for music, R to reset, and N for the next survey.

PICO OS 6: install the APK (no server needed), open LUMENFALL, tap **ENTER VR**, and use the right controller trigger as your flashlight. The left controller uses the active tool. The full control table is in [README.md](README.md).
