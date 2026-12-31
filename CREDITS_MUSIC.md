# Music credits — LUMENFALL

All ambient music in this build comes from [nullrights.com](https://nullrights.com/), whose catalog is dedicated to the public domain under **CC0 1.0 Universal** ([license text](https://creativecommons.org/publicdomain/zero/1.0/)). Commercial use, modification, and redistribution are permitted with no attribution required. Attribution is given here anyway out of appreciation for the artists.

The MP3 files are bundled locally in `public/music/` and loaded via relative `./music/*.mp3` paths so the game works offline in a PICO WebView APK. Playback loops through the three tracks in order at volume `0.28`; press **M** or click the **MUSIC ON [M]** HUD button to mute/unmute. Procedural WebAudio SFX in `src/game/Audio.js` are generated at runtime and are unaffected by the music toggle.

| Local file | Title | Artist | Duration | nullrights.com page | Original source |
| --- | --- | --- | --- | --- | --- |
| `public/music/refraction.mp3` | refraction | Tsorthan Grove | 2:51 | https://nullrights.com/track/2f8lkmy079 | https://opengameart.org/content/crystal-caverns |
| `public/music/dreams_of_utopian_clouds.mp3` | Dreams of Utopian Clouds | Tsorthan Grove | 2:38 | https://nullrights.com/track/cbxc68jh6w | https://opengameart.org/content/dreams-of-utopian-clouds |
| `public/music/led_twilight.mp3` | LED Twilight | Tsorthan Grove | 1:16 | https://nullrights.com/track/l3p3zvd2nd | https://opengameart.org/content/led-twilight |

## Attribution (optional, provided)

- "refraction" by Tsorthan Grove — nullrights.com / OpenGameArt.org, CC0 1.0
- "Dreams of Utopian Clouds" by Tsorthan Grove — nullrights.com / OpenGameArt.org, CC0 1.0
- "LED Twilight" by Tsorthan Grove — nullrights.com / OpenGameArt.org, CC0 1.0

Every track is instrumental, ambient / electronic, tagged meditative and relaxing (and soundscape / space where applicable) — a calm golden-hour bed for LUMENFALL's local-time puzzle loop.

Downloaded 2026-12-31 from `https://nullrights.com/download/<catalog-no>` (`x-license: CC0-1.0`). Files verified as valid MPEG-1 Layer III audio matching the catalog durations and byte lengths.
