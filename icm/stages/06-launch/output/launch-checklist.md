# Neon Dash: launch checklist

Seeded 2026-10-06, rewritten 2026-11-20 for the **live-before-Christmas plan**.
Tick with a date when confirmed. Tracker IDs in brackets.

## Phases 0-2: done

- [x] Keystore file + password backed up off the VPS [ND-002]
- [x] Play developer account (personal), app `io.github.ebarber79.neondash` created [ND-003]
- [x] AdMob real ad units, UMP consent, payments/tax + Play payout bank verified [ND-006, ND-014]
- [x] Developer site + `app-ads.txt` published (AdMob crawls only after the listing is public) [ND-007]
- [x] Gem packs live on Play billing; phone purchase verified on 1.11 [ND-005]
- [x] Store listing, icon, screenshots, privacy policy, ToS, data safety, content rating [ND-013, ND-015, ND-018]
- [x] Closed testing - Alpha: v12 (1.11) live 2026-11-17; Testers Community 15 testers [ND-028]

## Phase 3a: apply (Nov 21-23)

- [ ] Sat Nov 21: Play Dashboard opt-in count is 12+ for 14 days straight (human reads it) [ND-032]
- [ ] Sat-Sun: own testers play a few real runs (`~/Desktop/NeonDash-TESTER-PLAY-MESSAGE.txt`, human sends)
- [ ] Sun Nov 22: "refresh the production answers" (`report.py --days 14` + opt-in count) [ND-032]
- [ ] Mon Nov 23: apply for production; human clicks Apply [ND-032]
- [x] Ask Testers Community what happens after day 16 / on a Google rejection (sent Nov 21; replied Nov 21: testing started ~Nov 8, can apply Nov 22; on rejection = full refund OR free repeat run; testers only open the app, won't play; did NOT say whether testers stay opted in after day 16)

## Phase 3b: protect the fallback (Nov 23 until approved)

- [ ] NO new builds while production access is in review
- [ ] Remove NO testers / do not end the closed test until production is approved, so a rejection can be answered with an immediate reapply instead of a fresh 14 days

## Phase 3c: release (target Dec 1-7)

- [x] Production access approved (Google email 2026-11-22, confirmed in watched inbox)
- [x] (handoff CLAUDE-DESKTOP-NEONDASH-PRODUCTION-RELEASE.txt written 2026-11-22) SENT FOR REVIEW 2026-11-22 (human confirmed). Production release: v12 AAB (promote from Alpha), all countries, release notes; Claude Desktop handoff, human sends for review
- [x] Production release review passed, app public on Play ("Your update is live" 2026-11-22 16:13 UTC; public listing returns 200, dev website https://ebarber79.github.io/license.md/)
- [ ] Post-launch: real ad served, AdMob finds app-ads.txt, one real purchase works, gameplay report shows production build
  - [x] app-ads.txt served at https://ebarber79.github.io/app-ads.txt with the correct pub line (root of the declared dev website) — AdMob console verification can take up to 24h (human: AdMob > Apps > app-ads.txt tab)
  - [x] report shows 12 (1.11) traffic (same versionCode as Alpha, so builds.json needs no new key)
  - [ ] human: install from the PUBLIC listing on a non-tester account/phone, watch one real ad (do not tap it), buy one gem pack
- [ ] Start ND-038 / ND-040 (difficulty + engagement) once ~200 real runs exist

## Checkpoint

- **Dec 10:** if production access is not approved, decide: reapply and push for Christmas, or aim for early January. (Watcher Telegram.)
