# Omarchy-Style Theme Picker Implementation Plan

> **For agentic workers:** Execute inline in this session, using test-first changes. Preserve unrelated work and do not stage or commit files.

**Goal:** Replace the visible theme button with an accessible `T`-opened full-screen carousel whose previews are real screenshots of the club home page in each palette.

**Architecture:** Keep existing theme persistence, migration, and palette application intact. Add a small pure keyboard-action helper for tested shortcut behavior, portal the native-dialog picker to `document.body` so header-control CSS cannot shrink its slides, update the picker to use screenshot assets and include device mode as a carousel item, and document the screenshot-refresh workflow in the root agent instructions.

**Tech Stack:** React, native `<dialog>`, CSS, Node's built-in test runner, OpenCode Chromium browser screenshots.

**Spec:** Approved design recorded in the current conversation and `RESUME.md` under “Shared theme palette chooser.”

## Global Constraints

- Keep all 22 Wish Shelf themes and **Use device theme**; device resolves to White for a light system preference and Tokyo Night for dark.
- Keep per-browser persistence and migration from legacy `light`/`dark`.
- Keep arrow and swipe navigation; `Enter` selects the centered choice and `Escape` closes.
- Do not show a visible theme button; ignore the `T` shortcut in editable fields.
- Use actual main-app screenshots as theme preview assets and keep them current after graphical changes.
- Do not deploy, publish, push, merge, change Jellyfin media, or run Safari QA.

---

### Task 1: Test theme-picker keyboard actions

**Files:**
- Create: `client/src/club/theme-picker-keyboard.test.mjs`
- Create: `client/src/club/theme-picker-keyboard.mjs`

**Interfaces:**
- Produces `themePickerKeyAction(event, isOpen)`, returning `open`, `close`, `previous`, `next`, `select`, or `null`.

- [x] Write tests for opening with unmodified `T`, ignoring editable targets and modified/composing keys, navigating with arrows only while open, selecting with Enter only while open, and closing with Escape only while open.
- [x] Run `node --test client/src/club/theme-picker-keyboard.test.mjs` and confirm it fails because the helper does not exist.
- [x] Implement the smallest pure helper needed by those tests.
- [x] Rerun the focused test and confirm all assertions pass.

### Task 2: Rebuild the picker around screenshot previews

**Files:**
- Modify: `client/src/club/ThemePicker.jsx`
- Modify: `client/src/club/theme-picker.css`

**Interfaces:**
- Consume `themePickerKeyAction` and existing `CLUB_THEMES`, `stepThemeIndex`, and `useClub`.
- Render the 22 named theme screenshots plus one device-theme carousel item.

- [x] Remove the visible trigger and open the native dialog from the `T` action.
- [x] Keep keyboard focus in the dialog, restore focus on close, support Escape, and make Enter select the current center item.
- [x] Keep wraparound arrow controls and touch swipe navigation.
- [x] Render the active choice with its screenshot asset from `/theme-previews/<theme-id>.webp`; the device choice uses the currently resolved theme screenshot.
- [x] Apply the Omarchy-inspired full-screen blurred backdrop, large center preview, dimmed overlapping side previews, theme name, and edge navigation.
- [x] Keep responsive sizing and reduced-motion support.

### Task 3: Capture and wire real home-page screenshots

**Files:**
- Create: `client/public/theme-previews/<theme-id>.webp` for every ID in `CLUB_THEMES`

- [x] Use the OpenCode Chromium browser on the local main app route `/`; dismiss transient connection notices and use a neutral guest name if the page displays one.
- [x] For each theme ID, set `afterhours-theme` to that ID, confirm the corresponding palette is applied to the live app, and capture the main-app viewport as a WebP at a consistent width and crop.
- [x] Keep images limited to the main-app UI (not a synthetic preview); confirm all 22 expected assets exist and are reasonably sized.
- [x] Open the preview gallery and confirm center/side screenshots load, including device mode.

### Task 4: Make screenshot refresh mandatory for future visual changes

**Files:**
- Modify: `AGENTS.md`

- [x] Add a mandatory visual-change section instructing future agents to capture current Chromium screenshots of the real main app after any visual change, refresh all theme-preview screenshots from the live app in each palette, and record blockers rather than claiming visual QA when capture is unavailable.

### Task 5: Verify and checkpoint

**Files:**
- Modify: `RESUME.md`
- Modify: `IMPLEMENTATION_PROGRESS.md`

- [x] Run the focused theme/login/startup/A Dark Room suite (45/45 passed on 2026-12-24).
- [x] Run `npm test` (339 passed, 0 failed, 2 skipped), `npm run lint` (exit 0), `npm run build` (passed), and `git diff --check`.
- [x] In Chromium, verify `T` opens outside editable controls, `T` does not open from text fields, arrows and swipe move the gallery, Enter selects, Escape closes, the visible theme button is absent, and screenshots show the app in palette-specific colors.
- [x] Record exact results, visual checks, and untested device/accessibility behavior in both progress files.
