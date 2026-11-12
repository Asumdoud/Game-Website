# Stage4 — card-game rules and solo modes

Stage3 verified local signed checkpoint b176cc6; not pushed. Owner canceled Subframe; it made no changes.

Sequence:
1. Extract an isolated authoritative card engine:10-card hands, ordered Pick2/3, draw extras, shuffled anonymous plays, discard reshuffle, rotating judge, configurable match target, disconnect/rejoin/leave.
2. Add host-controlled computer seats and solo match/practice flows. Clearly label random bots (official Rando-style), not an invented AI humor service. No external AI credentials needed.
3. Integrate the attributed official printable classic as a selectable content pack while preserving original packs; animated hand/ordered selections/results and controls.
4. Rule tests plus real-client lifecycle/bot/match tests; Safari desktop and390px gameplay; docs/checkpoint.

Primary sources checked2026-11-11: https://www.cardsagainsthumanity.com/ links current official rules https://cdn.sanity.io/files/vc07edlh/production/56d42226c6771d4c7bdd5f225d506dc79caa6077.pdf . Basic rules: ten-card hand, onepoint to winning submission, rotate judge, refill; Pick2 preserves card order. Optional house variants remain separately tracked. Historic printable https://s3.amazonaws.com/cah/CAH_MainGame.pdf has500white/80black cards and an embedded CC BY-NC-SA2.0 license on page17; current website links4.0 separately, do not conflate editions. The imported card content retains attribution/noncommercial/sharealike and is not a paid expansion or latest retail deck.

Implementation now includes optional point wagers for a second ordered play, once-only pot transfer/refund, winner-led judge rotation and Packing Heat. Seven rule tests and a real-client card integration pass; original server integration updated for10cards/round-tagged ordered submissions. Need final full33-test run, desktop/390px Safari practice+bot-match QA, docs and signed local checkpoint. Full latest retail content, paid expansions, every optional house variant and cooperative card extensions remain separately open. No stage4 push/deployment.

## Completed verification and scope update
Owner requested faithful original CAH and the Xyzzy cards. All 42 decks from the explicitly CC BY-NC-SA 3.0 SQL database at upstream revision 10525012c69c76d902148828ff946545563faf80 are now included, with shared IDs deduplicated. US base default, no fixed goal default, actual title, optional original club packs retained. See server/data/README.md for complete inventory/provenance and THIRD_PARTY_NOTICES.md.

Final 34-test suite, lint and production build pass. Safari desktop: Rando match to target 1 completed/winner point; practice Make a haiku Draw 2/Pick 3 gave 12-card hand; ordered/reordered preview, favorite saved and survived reload/token reconnect. Follow-up Xyzzy US+Red Box selected via search and playable in practice. Actual 390px embedded viewport displayed hand/order/preview and controls without horizontal overflow; physical touch not tested. Test rooms left, normal dark hub restored. No hosted deployment or new push.

Known limits remain: latest retail editions/custom Cardcast not all included, every optional house variant not implemented, host first-Czar choice differs from physical convention, no co-op extension yet. Actual classic rules/content must be preserved when adding those extensions. Prior “Need final…” line above is historical and now resolved.
