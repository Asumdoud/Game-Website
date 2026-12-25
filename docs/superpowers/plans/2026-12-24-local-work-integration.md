# Local Work Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task with review checkpoints.

**Goal:** Reconcile the intended local Game-Website work with the refreshed `origin/main`, verify the combined result, then push and merge it without losing unrelated work.

**Architecture:** Preserve the seven local commits and the current dirty work as source material. Integrate against the latest `origin/main`, resolve overlapping app, game, and documentation changes deliberately, and publish only reviewed project files. Keep local-only environmental metadata and the unmatched OpenFront flag unless separately determined to be repository content.

**Tech Stack:** Git, Node.js/npm, the project’s Node test suite, ESLint, Vite build, and in-app Chromium for visual checks.

**Spec:** `AGENTS.md`, `RESUME.md`, `IMPLEMENTATION_PROGRESS.md`, and `docs/requirements.md`.

## Global Constraints

- Preserve all intended local commits, staged edits, unstaged edits, and untracked project work.
- Do not reset, discard, or overwrite unrelated work.
- Do not deploy, publish the site, or alter Jellyfin media.
- Do not commit credentials, `.DS_Store`, or accidental duplicate files.
- Run applicable tests, `npm run lint`, and `npm run build`; do not infer gameplay correctness from a successful build.
- For rendered-output changes, use local Chromium screenshots at desktop and narrow/mobile sizes; do not add Safari-specific checks.
- Do not push or merge until reconciliation and verification succeed.

---

### Task 1: Record and preserve the local source state

**Files:**
- Inspect: `git status --short`, `git log -3 --oneline`, `git diff`, and `git diff --cached`
- Inspect: all intended untracked source, test, documentation, and theme-preview files

**Interfaces:**
- Produces an inventory of local commits and intended working-tree content for integration.

- [x] **Step 1: Remove only confirmed accidental duplicates**

The verified byte-identical `openfront/* 2*` files and the five stray non-OpenFront `* 2` files were removed. Preserve `openfront/resources/flags/USA 1777.svg`, the theme work, implementation notes, and all other unrelated files.

- [x] **Step 2: Recheck repository state**

Run `git status --short`, `git log -3 --oneline`, and `git status -sb`. Confirm the duplicate files are gone and that staged, unstaged, and untracked work remains accounted for.

Expected: no `openfront/* 2*` duplicate copies and no five listed non-OpenFront `* 2` files; unrelated local work remains present.

### Task 2: Establish an isolated integration branch

**Files:**
- Git worktree based on the fetched `origin/main`

**Interfaces:**
- Consumes: current local `main`, including its seven local-only commits, and the saved inventory of dirty/untracked work.
- Produces: a separate integration worktree with remote history and local work available for reconciliation.

- [x] **Step 1: Create an integration worktree without changing the source checkout**

Create a named worktree from `origin/main`. Keep the current checkout intact as the source of all dirty work.

- [x] **Step 2: Bring in the seven local commits**

Merge the source checkout’s local `main` history into the integration branch. Preserve both histories; do not reset or force-update either branch.

- [x] **Step 3: Transfer intended dirty and untracked project changes**

Apply the staged and unstaged diffs separately, then copy the intended untracked source, tests, docs, and 22 theme-preview screenshots. Do not transfer `.DS_Store` or removed duplicate copies. Do not overwrite a remote file without reviewing its diff.

### Task 3: Reconcile overlapping changes

**Files:**
- `client/src/App.jsx`
- `client/src/games/CoinMaze.jsx`
- `shared/coin-board.mjs`
- `shared/coin-rules.mjs`
- `server/air-rules.test.js`
- `server/coin-rules.test.js`
- `server/coin.integration.test.js`
- `README.md`
- `IMPLEMENTATION_PROGRESS.md`
- `RESUME.md`
- `docs/REFERENCE_FIDELITY.md`
- `docs/game-controls.md`
- `docs/superpowers/specs/2026-12-22-shared-play-counters-and-game-shelf-design.md`

**Interfaces:**
- Consumes: current local behavior plus shared-play-counter and game-shelf changes already present on `origin/main`.
- Produces: one coherent implementation that preserves remote shared play counts and local game/theme work.

- [x] **Step 1: Review each conflict against both sides**

Inspect the full merge diff for the 15 overlapping modified paths. Preserve the remote shared-play-counter contracts and tests while retaining independent local behavior and accurate docs.

- [x] **Step 2: Add or update focused regression tests before behavior fixes**

For each discovered incompatibility, add the smallest regression test in the existing nearby test file, run it to observe the failure, then make the minimal correction.

- [x] **Step 3: Run focused rule, integration, theme, startup, and A Dark Room tests**

Run the repository’s relevant test files directly with Node’s test runner and confirm all pass before the full suite.

### Task 4: Verify the combined application

**Files:**
- All source and test files in the integration worktree
- `RESUME.md` and `IMPLEMENTATION_PROGRESS.md`

**Interfaces:**
- Consumes: the reconciled implementation.
- Produces: verified test/build evidence and an honest record of remaining gameplay or backend limitations.

- [x] **Step 1: Run the complete test suite**

Run `npm test`; investigate and fix any regressions before continuing.

- [x] **Step 2: Run lint**

Run `npm run lint`; resolve project-source, server, and shared-rule failures. Do not treat explicitly excluded upstream OpenFront warnings as project-source lint failures.

- [x] **Step 3: Run the production build**

Run `npm run build`; record any remaining advisory separately from failures.

- [ ] **Step 4: Refresh rendered-output evidence — desktop complete; narrow viewport blocked**

Use the in-app Chromium browser on the integration worktree’s local `/` route at a desktop viewport and a narrow/mobile viewport. Verify that the server belongs to this worktree. If Chromium or the app is unavailable, record the precise blocker in `RESUME.md`.

- [x] **Step 5: Record verification and limitations**

Update `RESUME.md` and `IMPLEMENTATION_PROGRESS.md` with exact commands and outcomes. Keep gameplay, physical touch, assistive-technology, hosted, and backend checks explicitly unverified unless actually exercised.

### Task 5: Publish the verified integration

**Files:**
- Git integration branch and its reviewed commits

**Interfaces:**
- Consumes: a clean, tested integration branch based on the latest `origin/main`.
- Produces: a pushed and merged result, or a clearly reported blocker if repository policy prevents it.

- [x] **Step 1: Review the final staged file list and diff**

Confirm no `.DS_Store`, accidental duplicate files, credentials, or unrelated work is staged. Run `git diff --check`.

- [ ] **Step 2: Commit coherent integration changes**

Use descriptive commit messages that reflect the reviewed feature or reconciliation. Keep the original seven local commits intact.

- [ ] **Step 3: Push the integration branch**

Push only after all verification passes. Do not force-push.

- [ ] **Step 4: Merge the verified branch**

Use the repository’s available merge path and confirm the resulting remote commit and branch state.
