# ND-042 ship log: Android v13 (versionCode 13 / 1.12), gentle opening speed

- Code: 79057bf (ND-042 Android: start 340 px/s, +24/s to 580, rejoins old curve at t=10 s; spawn
  spacing anchored at 420 so obstacles don't bunch). Bump 572570e. Only app-code change since v12.
- Tests: unit 48/48 (Pi, after bump); e2e 114/114 on 79057bf (2026-12-20).
- Built on VPS 2026-12-23 03:29 UTC (build-bundle.sh, gradle exit 0, log /root/neon-dash/build-v13.log).
- Artifact `~/Desktop/NeonDash-release-v13.aab` (9,326,454 B, sha256 3af1e5faceed5e3c…) + `gdrive:NeonDash/`.
- Verified: jar verified, signer CN=Neon Dash SHA-256 8C:B9:…:8C:8B (same as v6-v12), manifest
  versionName 1.12, APP_BUILD 13 (1.12), IS_TESTING=false, START_SPEED = 340 in the bundled game.js.
- Web half already live since 2026-12-22 (5ed22e0 on master).
- Upload: human step (Play Console, production track). Then re-check report.py FIRST_OBSTACLE_MAX_SCORE (130).
