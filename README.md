# Touch Rummy

Standard Rummy (2–4 players, vs. friendly AI at 3 difficulty levels) for Android and iOS, built with Capacitor around a bundler-free web app in `www/`.

- `npm test` — rules engine + AI tests
- `npm run validate:assets` — check skin references
- `npx cap sync` (Node ≥ 24) then open `android/` or `ios/App`
- Artwork is swappable without code changes: see [`www/assets/README.md`](www/assets/README.md)
- CI: `.github/workflows/android.yml` (debug APK prerelease + release AAB) and `ios.yml` (unsigned build/ipa). Store signing requires your own keystore / Apple certificates.
