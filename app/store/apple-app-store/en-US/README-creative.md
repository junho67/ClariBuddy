# App Store creative assets (en-US)

Built to Apple's Creative Assets and App Preview specifications
(developer.apple.com/help/app-store-connect/reference/app-information/).
All UI shown is real ClariBuddy screens; the ambassador is Hazel (vector art from
`src/components/hazel/hazelSvg.ts`, so it stays sharp at every size).

## creative-assets/

| File | Placement | Size | Safe area (key art stays inside) |
|---|---|---|---|
| `universal_5244x2950.png` | Universal (header + search, Today/Games hero) | 5244 × 2950, 16:9, PNG | 1402 × 962 at (1921, 660) |
| `product-page-header_3840x1646.png` | Product page header | 3840 × 1646, 21:9 | 1646 × 661 at (1097, 493) |
| `search-results_3840x2560.png` | Search results (max) | 3840 × 2560, 3:2 | 2168 × 1030 at (836, 765) |
| `search-results_1920x1280.png` | Search results (min) | 1920 × 1280, 3:2 | 1084 × 515 at (418, 383) |

All are RGB with no alpha channel. Hazel and the headline sit inside each safe area;
the phones and staff lines are auxiliary art that may be cropped on smaller devices.
Text is English only, matching the store's only localization (en-US). Add a
localized set if you add more App Store languages.

## app-preview/

`claribuddy-app-preview_886x1920.mp4`: iPhone app preview (accepted for the 6.9", 6.5",
6.1" and 5.8" display groups).

- 886 × 1920 portrait, 30 fps, H.264 High @ L4.0, progressive, 28.0 s (limit 15–30 s)
- Audio: AAC stereo, 48 kHz (silent track, because previews autoplay muted)
- Story: Hazel says hi → Home → first lesson heard in tune → "You learned E!" →
  Long-tone tuner → 3D fingerings → Metronome → Song library → fades back to Hazel
  so the loop is seamless.
- Poster frame: the default (5 s) lands on the lesson screen, which works on its own.

Note: the average video bitrate is about 5 Mbps. Apple's 10–12 Mbps is a target,
and these mostly still UI frames don't need more. If App Store Connect rejects the
file, re-encode with a higher constant bitrate.
