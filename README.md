# LUMENFALL

**Time only moves where you shine the light.**

A spatial voxel + rigid-body physics puzzle built for the **Build with AI — PICO Space Program** competition. Illuminate a frozen architectural diorama with your Lumen beam; only lit matter advances under gravity while everything in shadow freezes into an immovable collider. Bind three unpersuadable **Ground Anchors** into a triangle and deliver the Courier to the settled ground.

- Rendering: **Three.js** (instanced voxels, procedural architectural textures, WebXR)
- Rigid bodies: **Box3D by Erin Catto** (`box3d-wasm/standard`) with compound box hulls, joints, CCD, raycasts and explosions
- Custom physics layer: per-cluster **local-time solver** (λ from beam exposure, `gravityScale` + dynamic/kinematic gating, bond isomerism, structural stress → connected-component fracture, lit↔frozen contact handoff), plus a pure-JS sequential-impulse fallback when WASM is unavailable
- Zero external image/audio assets: all textures are generated on canvas, all SFX synthesized with WebAudio, and the bundled music is CC0 public domain

## Run locally

```bash
npm install
npm run dev        # http://127.0.0.1:5173/
npm run build      # static bundle in dist/ (relative ./assets + ./music paths)
npm run preview
```

> Windows PowerShell users: if `npm.ps1` is blocked by execution policy, run
> `node "C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js" install`.

## Controls

| Input | Action |
|---|---|
| Mouse move | Aim the Lumen flashlight (always on in LUMEN mode) |
| Hold LMB / VR trigger | Shine the beam while using another instrument |
| RMB drag | Orbit camera (WASD pans, Shift+Scroll zooms) |
| `1`–`6` | Lumen · Import · Bond · Pulse · Scan · Phase |
| `B` | Cycle bond type: `+` weld, `→` sequence, `⇒` produce, `−` sever, `⋛` clamp, `∥` brace |
| `F` | Pulse (impulse + stress fracture, costs 1 ACTION) |
| `G` | Grab / place cluster or imported atom (Q/E adjusts height) |
| `Tab` | Scan: per-slot residual ledger and first broken link |
| `Space` | Global freeze / resume |
| `Z` | Undo last BITS/ACTIONS spend |
| `R` / `N` | Reset level / Next level |
| `M` | Music mute / unmute |
| Scroll | Beam aperture (width) |

**WebXR:** click **ENTER VR**. Right controller trigger shines the Lumen beam and points all tools; left controller select uses the active tool, squeeze fires a Pulse, thumbstick cycles instruments. `dom-overlay` keeps the HUD visible in-headset.

## Rules derived from the Tether figures

The mechanics are not decorative citations — they are enforced by `src/game/Rules.js` and `src/physics/PhysicsWorld.js`:

| Figure | Game mechanic |
|---|---|
| **Fig 2 · The Ground** | Three fixed, unpersuadable Ground Anchors; static terrain never certifies an anchor — a dynamic, ground-connected, bonded cluster (or the courier) must settle it. Decoy decks can agree with each other and still be wrong. |
| **Fig 12 · The Bond** | Same voxels + different bond = different collapse behaviour (`+ → ⇒ − ⋛ ∥`). **BITS** price description (bonds/imports) and **ACTIONS** price testing (pulses/placements); they are displayed and ranked separately, never summed. |
| **Fig 13 · Minimum Viable Set** | Six load-bearing invariants evaluated per slot: states `space, time, energy` × structures `spectrum, gradient, network`. |
| **Fig 6 · Closure & Import** | Recombining the starting palette cannot invent a new atom. Special `ANCHORSTONE` / `KEYSTONE` atoms must be physically imported from an external node. |
| **Fig 1 · The Agent Loop** | Residual ledger is **per slot, never aggregated**; SCAN reveals which invariant is broken on each cluster. |
| **Fig 7 · The Room Chain** | Repeating one instrument on one slot raises staleness ρ, eroding effectiveness; switching readings refreshes the channel. |
| **Fig 3 · Dependency Chain** | The HUD names the *first* missing link rather than an average score. |
| **Fig 14 · Six Readings** | Each instrument reads one property completely and is blind to the rest; Phase inverts the beam so time moves in shadow. |

## Surveys

1. **FIRST LIGHT** — local time: sweep the beam down a terracotta ramp to deliver the Courier.
2. **THE BOND** — bond isomerism: weld three beams across a chasm before lighting them.
3. **IMPORT** — import the ANCHORSTONE atom from an external pedestal to close the high triangle.
4. **GRADIENT** — spend a directed difference (counterweight + pulse) to reach the high terrace.
5. **THE GROUND** — two agreeing glass decoys drift; only the fixed red anchor settles the verdict.
6. **ROUND TRIP** — macro head-start brace + micro bond tuning + keystone import.
7. **SOLSTICE SANDBOX** — free architectural destruction with PULSE and local time.

## Art direction

Procedural canvas materials (terracotta brick, warm limestone stucco, cobalt-and-white ceramic rosette tile, brushed brass, cedar slats, solar blue glass, charcoal slate, crimson lacquer), golden-hour directional sunlight with deep blue frozen shadows, a volumetric amber Lumen cone, and Daedalus-inspired white triangular ground gates.

Music: three CC0 1.0 ambient tracks by Tsorthan Grove via [nullrights.com](https://nullrights.com/) — see [CREDITS_MUSIC.md](CREDITS_MUSIC.md).

## PICO platform packaging

An installable offline APK is included at [`LUMENFALL_PICO.apk`](LUMENFALL_PICO.apk) and as an immutable [GitHub release v1.0.0](https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk) (`com.isaiahnwu.lumenfall`, PICO OS 6 WebView + WebXR host, full `dist/` and CC0 music bundled). See [pico/README.md](pico/README.md) for PICO CLI setup, emulator testing and Gradle rebuild steps. The static `dist/` bundle uses relative paths so it can also be hosted directly for the PICO Browser.

**Demo video:** https://youtu.be/DOtBmZedggA (2:51) · **Devpost submission:** https://devpost.com/software/lumenfall-qwl53a · [SUBMISSION.md](SUBMISSION.md)

## Submission

See [SUBMISSION.md](SUBMISSION.md) for the Devpost description draft, track/category choices, and testing instructions.

## License

MIT — see [LICENSE](LICENSE). Third-party credits in [CREDITS_MUSIC.md](CREDITS_MUSIC.md).
