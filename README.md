# LUMENFALL

**A PICO VR voxel physics puzzle game about triangulation.**

You bind three Ground Anchors into a triangle, settle the ground, and bring a small red courier home.

LUMENFALL is a VR game built for the [Build with AI, PICO Space Program](https://pico-space-program.devpost.com/) competition. Each survey hands you a quiet architectural diorama and a few instruments. You sweep the Lumen beam to wake the blocks you want to move, leave other blocks frozen in place as walls, weld or brace them together, import special atoms from outside the room, and scan for the first broken link. The goal is always the same: close the triangle and deliver the courier. It also runs in a desktop browser.

> *Three anchors hold the verdict. **Everything else is setup.***

![LUMENFALL gameplay: the Lumen beam sweeps a terracotta survey ramp on a bright stylized island](screenshots/gameplay-first-light.jpg)

## Try it in this order

> ***Play it right now in your [browser](https://isaiahn.github.io/lumenfall/), or [watch the demo video](https://youtu.be/DOtBmZedggA). Download the [installable APK](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk) for PICO. Open the [Devpost page](https://devpost.com/software/lumenfall-qwl53a) if you want the full story.***

The source is open under MIT at [github.com/IsaiahN/lumenfall](https://github.com/IsaiahN/lumenfall). The app runs offline, so the APK needs no server.

## Run locally

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
npm run build      # static bundle in dist/, relative ./assets + ./music paths
npm run preview
```

If Windows PowerShell blocks `npm.ps1`, run `node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install` instead.

## Controls

| Input | Action |
|---|---|
| Mouse move | Aim the flashlight (always on in LUMEN mode) |
| Hold left mouse / VR trigger | Shine while using another tool |
| Right mouse drag | Orbit camera (WASD pans, Shift+Scroll zooms) |
| `1` to `6` | Lumen, Import, Bond, Pulse, Scan, Phase |
| `B` | Cycle bond type: `+` weld, `→` sequence, `⇒` produce, `−` sever, `⋛` clamp, `∥` brace |
| `F` | Pulse (a push plus stress fracture, costs 1 ACTION) |
| `G` | Grab or place a cluster or imported atom (Q/E adjusts height) |
| `Tab` | Scan: leftovers per slot and the first broken link |
| `Space` | Freeze or resume everything |
| `Z` | Undo the last BITS or ACTIONS spend |
| `R` / `N` | Reset level / Next level |
| `M` | Music on or off |
| Scroll | Beam width |

In VR, click **ENTER VR**. The right controller trigger shines the beam and aims every tool. The left controller select uses the active tool, squeeze fires a Pulse, and the thumbstick cycles tools. The HUD stays visible in the headset through `dom-overlay`.

## How it's built

- **Three.js** draws the instanced voxels, the volumetric beam, and the WebXR view.
- **Box3D by Erin Catto** (`box3d-wasm/standard`) handles the rigid bodies, compound box hulls, joints, raycasts, and explosions.
- **Our custom solver** gives each cluster its own local clock. It tracks beam exposure, gates gravity, handles bond types, and fractures clusters when stress builds up. There's a small pure JS fallback if WASM isn't available.
- **No outside images or paid audio.** Every wall and tile is drawn on a canvas in code. Every sound effect is made in WebAudio. The three ambient tracks are CC0 1.0 by Tsorthan Grove from [nullrights.com](https://nullrights.com/), listed in [CREDITS_MUSIC.md](CREDITS_MUSIC.md).

## Where the rules came from

The rules come from the [Tether figures](https://github.com/IsaiahN/tether/tree/general-agent/figures/svg). They aren't just citations in a readme. `src/game/Rules.js` and `src/physics/PhysicsWorld.js` actually enforce them.

| Figure | What it does in the game |
|---|---|
| **Fig 2, The Ground** | Three fixed anchors that can't be persuaded. Static stone never counts as an anchor. A live, ground connected, bonded cluster or the courier has to settle it. Decoys can agree with each other and still be wrong. |
| **Fig 12, The Bond** | Same voxels, different bond, different collapse (`+ → ⇒ − ⋛ ∥`). **BITS** count what you describe. **ACTIONS** count what you test. They stay on separate lines and we save your best on both. |
| **Fig 13, Minimum Viable Set** | Six things every slot has to keep true: states `space, time, energy` and structures `spectrum, gradient, network`. |
| **Fig 6, Closure and Import** | You can't invent a special atom by mixing the starting palette. `ANCHORSTONE` and `KEYSTONE` have to be imported from an outside pedestal. |
| **Fig 1, The Agent Loop** | Leftovers are tracked per slot, never lumped into one score. SCAN shows which rule is broken on each cluster. |
| **Fig 7, The Room Chain** | Using one tool on one slot over and over raises staleness and makes it weaker. Switching readings refreshes the channel. |
| **Fig 3, Dependency Chain** | The HUD names the first broken link instead of an average. |
| **Fig 14, Six Readings** | Each tool reads one thing completely and misses the rest. Phase flips the beam so time moves in shadow. |

If you want to follow the bigger system behind the rules, [WATSON](https://github.com/IsaiahN/watson-gpt) is open too.

## The surveys

1. **FIRST LIGHT.** Sweep the beam down a terracotta ramp to bring the courier home.
2. **THE BOND.** Weld three beams across a gap before you light them.
3. **IMPORT.** Bring an Anchorstone in from a side pedestal and bond it to both planks.
4. **GRADIENT.** Wake a heavy slate block to tip the lane. A difference is something you can spend.
5. **THE GROUND.** Two glass decks agree with each other. Neither one holds. Build toward the red triangle.
6. **ROUND TRIP.** Scan the leftovers, import a Keystone, close the brace, and deliver the courier.
7. **SOLSTICE SANDBOX.** Knock a whole courtyard apart with Pulse and local time.

## Art direction

The world is a bright stylized outdoor island under a painted cyan sky, with rolling spring grass, rounded cream-rock mesas capped in green, chunky low-poly pines, wildflowers, and turquoise lakes. Everything outside the puzzle terrace stays clear of the play space, and the scenery is procedural so the APK needs no image files.

The diorama materials are drawn in code too: terracotta brick, warm limestone stucco, cobalt and white rosette tile, brushed brass, cedar slats, solar blue glass, charcoal slate, and crimson lacquer. Bright sun hits one side while frozen blocks sit in cool blue shadow. A warm amber cone shows where the Lumen beam lands. The triangular ground gates borrow their crisp white shape from Daedalus on Quest.

### More screenshots

| | |
|---|---|
| <img src="screenshots/title-screen.jpg" alt="Title folio" width="420"/> | <img src="screenshots/gameplay-bond.jpg" alt="The Bond survey" width="420"/> |
| <img src="screenshots/gameplay-scan-ledger.jpg" alt="Scan and the residual ledger" width="420"/> | <img src="screenshots/gameplay-sandbox.jpg" alt="Solstice Sandbox" width="420"/> |
| <img src="screenshots/result-ground-settled.jpg" alt="Ground settled certificate" width="420"/> | |

## PICO packaging

[`LUMENFALL_PICO.apk`](LUMENFALL_PICO.apk) is in the repo, and the same signed build is an immutable [GitHub release v1.0.0](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk). Package name is `com.isaiahnwu.lumenfall`, minSdk 32, targetSdk 35. The Android host uses `WebViewAssetLoader` to serve the bundled `dist/` and CC0 music from a secure local origin, so WASM, audio, and WebXR all work offline. Rebuild steps are in [pico/README.md](pico/README.md).

A browser mirror of the demo lives at [LUMENFALL_DEMO.mp4](LUMENFALL_DEMO.mp4), and the full write up is in [SUBMISSION.md](SUBMISSION.md).

## License

MIT. See [LICENSE](LICENSE). Music credits are in [CREDITS_MUSIC.md](CREDITS_MUSIC.md).
