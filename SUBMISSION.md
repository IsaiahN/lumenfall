# Devpost submission draft — LUMENFALL

**Competition:** Build with AI — PICO Space Program (https://pico-space-program.devpost.com/)
**Track:** Best Unity Track Submission (other game engine that builds for PICO — WebXR/WebSpatial Android host), *or* Best Native Spatial SDK Track Submission if wrapped in the PICO Spatial SDK Kotlin host.
**Optional categories:** Best Use of Agentic Workflow, Best Use of Frontier Models (if an in-app frontier model feature is enabled before submission), Most Viral on Social (#PICOSpaceProgram).

## Short description
A spatial voxel-physics puzzle where **time only moves where you shine the light**. Sweep a volumetric Lumen beam across a frozen architectural diorama to wake rigid bodies, bond and import voxel structures, and triangulate three immovable Ground Anchors to deliver a Courier home.

## Inspiration
- **Local time:** Justin Ankrom's "time only moves wherever I shine my flashlight" and the r/accelerate discussion — turned from a tech demo into a game with goals, budgets, failure states and six escalating surveys.
- **Voxel + rigid-body destruction:** Niel (@nieltenghu) / Solstice Metropolis — Three.js rendering, Box3D by Erin Catto, custom solver, tactile architectural demolition.
- **SDF material & lighting craft:** Tykra (@ty_kra_lab) — terracotta plaster, glazed tile, time-of-day light.
- **Pure-code WebGL worlds:** Klaus (@askKlaus) — ambition bar for procedural materials and light.
- **Spatial VR puzzle clarity:** Daedalus (Meta Quest) — three glowing triangular gates and crimson/charcoal/white graphic language.
- **Logic system:** The Tether figures (`github.com/IsaiahN/tether/tree/general-agent/figures/svg`) supplied the actual rules: Fig 2 Ground, Fig 6 Import, Fig 12 Bond (two separate currencies), Fig 13 Six Invariants, Fig 1 Per-slot residuals, Fig 7 Stale chains, Fig 3 First broken link, Fig 14 Six readings.

## How it was built (AI tools & models)
Built agentically in OpenCode with frontier chat models: researched the Devpost rules, PICO developer space, reference X posts/videos and the Tether SVG figures; authored the Three.js scene, procedural material generator, Box3D WASM integration, custom local-time/bond/fracture solver, rule engine, HUD, WebXR controller input, and PICO packaging scaffold; verified visually in real Chrome and iterated on screenshots. Two parallel subagent rooms handled CC0 music curation/integration and genre-mechanic research. No third-party images or copyrighted audio — all textures are canvas-generated, SFX are WebAudio-synthesized, and the three ambient tracks are CC0 1.0 from nullrights.com.

## Submitted (2026-12-31)
1. **Public repo:** https://github.com/IsaiahN/lumenfall (MIT license visible at top).
2. **APK:** [`LUMENFALL_PICO.apk`](LUMENFALL_PICO.apk) — debug-signed, offline bundle (`com.isaiahnwu.lumenfall`, minSdk 32 / targetSdk 35), also published as an immutable GitHub release asset: https://github.com/IsaiahN/lumenfall/releases/download/v1.0.0/LUMENFALL_PICO.apk . Built with Gradle + `androidx.webkit.WebViewAssetLoader` from `pico/`; rebuild steps in `pico/README.md`.
3. **Demo video (<3 min):** https://youtu.be/DOtBmZedggA (2:51) — title card, Surveys 01–03 & 06, ground triangle closure, Courier delivery, and Solstice Sandbox voxel fracture, with CC0 music (`Refraction` by Tsorthan Grove).
4. **Devpost page:** https://devpost.com/software/lumenfall-qwl53a — track **Best Android Track Submission**; optional categories **Best Use of Agentic Workflow** and **Best Use of Frontier Models**; representative Isaiah Nwukor (United States); Emulator Project; full written description + testing instructions + AI tools disclosure.

## Testing instructions
Desktop: `npm install && npm run dev` → `http://127.0.0.1:5173/`. PICO OS 6: install the APK (no server needed), open LUMENFALL, tap **ENTER VR**, use right controller trigger as the flashlight and left controller for tools.

## Future plans
- Additional surveys introducing `⇒` production bonds and `⋛` load clamps as first-class puzzle verbs.
- Frontier-model level designer that proposes new triangulated layouts verified by the six-invariant solver.
- Greedy-meshed voxel colliders and destructive fracture at battlefield scale (per Niel's stated ambition).
- Cross-device co-op: one player holds the clock, the other builds in the lit region.
