> Merged into the live game as part of **v0.26.0** (see CHANGELOG.md). The notes below are the original build's own, written against its v0.23.0 baseline: the live game additionally keeps the age gate, Lunatics Only lock, secret fighters and v25 / LU250 online rooms, and hides the direct-game link where the members lock would block it.

# Lunacy Unlocked v0.24.0

## What changed

The desktop and phone HUDs use stable dark panels, fitted fighter names, segmented health bars, separate guard/finisher meters and clear fall scores. Selection cards have stronger contrast and retain the supplied full-color portraits. Menus use static shading instead of backdrop blur. Startup logos fade without the old brightness spike. The loading dialog now gives visible activity feedback and respects reduced-motion preferences.

Roster data is bounded to two attempts of eight seconds each, including response decoding. A classic-script watchdog handles modules that fail or never finish loading, with Retry and Open Game Directly controls. Disabled JavaScript has a visible explanation. Menus no longer wait for an arena preview or audio playback to begin. Required match artwork still has its existing timeout, cancel and retry flow.

Gamepad reads tolerate browser permission/policy failures and retain keyboard/touch input. Controller state is read once per animation frame instead of again for every catch-up simulation step. Audio play/resume failures and promises that never settle cannot gate the UI. Optional sound loading remains bounded and separate from game initialization.

The renderer can reuse one composed arena bitmap. The temporary 1280×720 canvas is released after its snapshot is created; old/stale bitmaps are closed. An unsupported or failed bitmap API falls back to drawing the original arena. No pixel readback, new CDN, tracking, or account service is added. The 60 Hz simulation, current render budget, phone geometry and existing memory limits remain in place.

## Preserved

All 40 fighters, roster order, original artwork, source packs, approved ratings, controls, moves, physics, wins, medals, arcade/championship saves, music and online wire format remain unchanged. Bigfoot is present; Yabo remains removed. Online stays on v22 / LU230 because this is a presentation/startup release with no simulation change.

## Verification

- 336 automated tests passed, including the previous 327 plus failure injection for stalled requests/bodies, denied gamepads, pending audio, blocked modules, late startup recovery, optional previews and cache lifetime failures.
- Release validation checked JavaScript syntax, UI references, all 40 fighters, 4,961 animation entries, six arenas, both music tracks and 61 runtime sound samples.
- A local HTTP check followed the runtime module graph and verified JavaScript MIME types and the full roster.
- The actual game renderer was inspected at 1280×720 desktop, 768×576 portrait and 960×540 landscape. Existing roster-wide tests exercise movement/crops, both facings, weapons, top-rope states, combat and saved modes.
- Native render timings were compared with the original build under the same conditions. A slower live-canvas cache was caught and replaced with immutable snapshots. These timings are a local regression check, not a claim about Brave, phone or GPU FPS.

## Brave/Linux tester follow-up

The screenshot alone does not identify the exact blocked resource or browser exception. This release fixes confirmed loading/error-handling weaknesses in the source, but it has not been verified on the reporter's Brave/Linux device. Retest the same game URL and the direct game URL. If it still fails, send the visible startup message, Brave version and first console/network error. Avoid clearing site data, which holds local wins and saved runs.

Browser behavior references:
- https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads
- https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play
- https://github.com/brave/brave-browser/wiki/Shields-Debugging-Guide

The Episode 5 report concerns the host site's video availability and is outside this game ZIP. No live deployment, Git push, physical-phone test or live multiplayer-session test was performed.

## Running the full project

Extract the complete ZIP, open a terminal in `lunacy-unlocked`, and run `npm start` with Node 20 or newer. Open the localhost address it prints. For hosting, upload the contents of `dist` to the game's folder, including all assets and the new startup files. Do not open `dist/index.html` through a `file://` address: module and data requests require an HTTP server.
