# Game Website continuation

This folder is a real local Git checkout of Asumdoud/Game-Website, not the VS Code virtual GitHub view.

When the user says **continue**, resume the full game-website implementation. Start by reading `RESUME.md`, `IMPLEMENTATION_PROGRESS.md`, and `docs/requirements.md` in that order. Check `git status --short`, `git log -3 --oneline`, and the current sources before changing files. Preserve unrelated/concurrent work. Do not ask the user to repeat requirements already recorded.

Do the next concrete implementation stage from RESUME.md, not just planning. Maintain the full requested scope, and do not treat a reference-inspired prototype as a full clone. Keep unfinished games explicitly tracked. Ask only for material missing input or actual license restrictions; proceed with independent work while waiting. Do not deploy or publish the site. Do not alter Jellyfin media.

After each meaningful stage, update RESUME.md with the exact current state, next actions, commands, pending decisions, and verification. Keep IMPLEMENTATION_PROGRESS.md's game matrix honest. Record failures and untested gameplay; never infer that passing a build proves a game works. If interrupted mid-stage, make the checkpoint say so. Prefer local Git commits for coherent verified stages; do not push or merge without the user's request.

Run applicable rule/integration tests, `npm run lint`, and `npm run build`. For UI work, keep Safari gameplay checks at mobile/390px CSS sizes where applicable; the owner has waived local Safari desktop checks project-wide, so they are not completion gates. This does not waive physical-device or hosted verification, and those must not be inferred from responsive CSS checks. Preserve upstream licenses and attribution in `client/public/games/adarkroom/`. Lint our source, server, and shared rules; upstream source is separate and its React-inapplicable warnings are excluded intentionally.

Scope: all games linked/listed in the Google Doc, **all interactive Google Doodles plus Google Search games**, and preservation of the original games. Read the recorded clarification. Music content is to come from the user's Jellyfin/Umbrel library, read-only; never commit credentials. The user later requested copying cleared media into GitHub; the user clarified a small curated set is sufficient and the site is private for friends. Eight recordings are now copied; see RESUME.md. Upload to the private feature branch is explicitly requested. Preserve Umbrel originals and follow that newer request once resolved. Full game list and reference details are in docs/requirements.md and IMPLEMENTATION_PROGRESS.md.

Browser preference explicitly confirmed by the owner: use Safari through JavaScript computer-use tools, not Opera. Earlier Opera/IAB checks were before that correction. Do not silently resume those browser routes. Use APIs/CLI for Git, build/tests, filesystem and service operations as appropriate; browser UI work stays in Safari.
