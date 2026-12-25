# Game Website continuation

This folder is a real local Git checkout of Asumdoud/Game-Website, not the VS Code virtual GitHub view.

When the user says **continue**, resume the full game-website implementation. Start by reading `RESUME.md`, `IMPLEMENTATION_PROGRESS.md`, and `docs/requirements.md` in that order. Check `git status --short`, `git log -3 --oneline`, and the current sources before changing files. Preserve unrelated/concurrent work. Do not ask the user to repeat requirements already recorded.

Do the next concrete implementation stage from RESUME.md, not just planning. Maintain the full requested scope, and do not treat a reference-inspired prototype as a full clone. Keep unfinished games explicitly tracked. Ask only for material missing input or actual license restrictions; proceed with independent work while waiting. Do not deploy or publish the site. Do not alter Jellyfin media.

After each meaningful stage, update RESUME.md with the exact current state, next actions, commands, pending decisions, and verification. Keep IMPLEMENTATION_PROGRESS.md's game matrix honest. Record failures and untested gameplay; never infer that passing a build proves a game works. If interrupted mid-stage, make the checkpoint say so. Prefer local Git commits for coherent verified stages; do not push or merge without the user's request.

Run applicable rule/integration tests, `npm run lint`, and `npm run build`. For UI work, record untested gameplay; a passing build does not prove gameplay. Physical-device or hosted verification remains separate and must not be inferred from responsive CSS checks. Preserve upstream licenses and attribution in `client/public/games/adarkroom/`. Lint our source, server, and shared rules; upstream source is separate and its React-inapplicable warnings are excluded intentionally.

Scope: all games linked/listed in the Google Doc, **all interactive Google Doodles plus Google Search games**, and preservation of the original games. Read the recorded clarification. Music content is to come from the user's Jellyfin/Umbrel library, read-only; never commit credentials. The user later requested copying cleared media into GitHub; the user clarified a small curated set is sufficient and the site is private for friends. Eight recordings are now copied; see RESUME.md. Upload to the private feature branch is explicitly requested. Preserve Umbrel originals and follow that newer request once resolved. Full game list and reference details are in docs/requirements.md and IMPLEMENTATION_PROGRESS.md.

Use APIs/CLI for Git, build/tests, filesystem and service operations as appropriate. For browser interaction, follow any browser preference the owner gives for that task.

## Visual changes and screenshot refresh

- This applies to every change that can alter rendered output, including layout, CSS, component markup, copy, colors/themes, icons, images, responsive behavior, and motion—not only tasks described as a redesign.
- After a visual change, use the in-app Chromium browser on this checkout's local main app route (`/`) to capture the real page at a desktop viewport and a narrow/mobile viewport. Check the app's `localhost` port is serving this checkout rather than another worktree. Dismiss transient connection banners and use a neutral guest name; do not capture private names, credentials, or tokens.
- Refresh every `client/public/theme-previews/<theme-id>.webp` asset from screenshots of the actual main app page, one palette at a time using the IDs in `shared/club-themes.mjs`. Do not substitute fabricated cards, generated images, or screenshots from an older UI. Keep the preview crop and output dimensions consistent, then verify all 22 theme screenshots load in the picker; device mode uses the screenshot for the currently resolved palette.
- If Chromium or the running app is unavailable, record the exact blocker and the screenshot work left pending in `RESUME.md`; do not claim visual verification or current screenshots. Record actual viewport dimensions and limitations. Never add Safari-specific verification steps.
