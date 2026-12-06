# v0.26.1 — Loads in Brave (and with uBlock Origin)

- The game never finished loading in Brave. Cause: Brave Shields and uBlock Origin use the uBlock "Badware risks" list, which blocks every `github.io/*/fullscreen.js` (a rule aimed at scam pages). The game's own `dist/src/fullscreen.js` matched it, and one blocked module stops the whole game. The file is now `dist/src/screen-mode.js`; nothing else changed in it.
- Checked every game file and online address against EasyList, EasyPrivacy, the uBlock Origin lists and Brave's own lists: that was the only match. A new test fails the build if a blocked file name comes back.
- Reproduced by blocking that one file in Chromium (v0.26.0: RETRY LOADING; v0.26.1: loads). Not run in Brave itself. 383 tests.

# v0.26.0 — Presentation build merged, livelier wrestlers

**Merged the "presentation and browser resilience" build (shipped as a v0.24.0 ZIP on the older v0.23.0 line) into the live game.** Every live fix and feature is kept.

- New match HUD on desktop and phones: dark panels, fitted names, segmented health bars, separate guard and finisher meters, HP read-out and fall markers. It was rebuilt to cover everything the live game has that the ZIP did not: Tag Team (partner name and health, TAG %), Tornado Tag (both partners per side), Elimination (wrestlers left), 4-player labels (YOU / ONLINE / CPU · P1–P4), controller kick-out prompts and pins on any wrestler.
- Cleaner fighter cards, setup controls and dialogs (polish.css); menu blur and roster-image filters removed for speed. Loading shows a progress bar.
- Start-up is more robust: the roster download has a time limit and one retry, a watchdog shows RETRY LOADING if the game's code is blocked or stalls, menus no longer wait for the arena preview or for sound, a denied controller permission no longer interrupts play, and controllers are read once per frame.
- The arena backdrop is composed once and reused (one bitmap), with a fallback where browsers refuse it.
- Kept from the live game: secret fighters, the date-of-birth gate (the watchdog only starts after it), the Lunatics Only lock (the ZIP's "open game directly" link is hidden where the lock would block it), the closer action camera, Jeff Lane's roster corrections, match reports to jcwlunacy.net, 4 on 4 Elimination, online 4-player rooms, Tag/Tornado, controller mode and Bigfoot's ratings. No artwork, sound or roster record changed.
- The default CPU opponent is no longer a mirror of your own pick.

**Sprite animation and movement** (drawing only — moves, speeds, reach, timing, saves and online play are unchanged, so v0.25 players can still share rooms):

- Legs follow the ground actually covered, so feet no longer skate while a walk speeds up into a run, and a wrestler pushing against the ropes or an opponent shuffles instead of marching on the spot. Walk and run keep one continuous step cycle.
- Walking and running have a small bounce per step and lean into the direction of travel; jumps lean too, stretch on the way up and squash on landing, with a puff of dust on landings and hard stops.
- Turning round has a quick pivot instead of an instant mirror flip.
- Heavy strikes and weapon swings pull back in the wind-up and drive forward on contact. The wrestler taking the hit rocks back and rattles during the hit pause; a body hitting the mat bounces once.
- Idle stance breathes and sways a little more.
- All of it switches off with the device's Reduce Motion setting.
- 13 new tests (382 total). Checked with frame-by-frame before/after strips of the real renderer, full matches on desktop and phone layouts, and a two-browser online 4-player match.

# v0.25.3 — You control your tag partner

- **TAG TEAM · CPU**: you now control both wrestlers on your team. Tag in your corner (TAUNT) and you take over your partner; tag back and you're the first wrestler again. The CPU no longer plays your partner, so it can't stay in and lose the match for you. The CPU team still tags on its own.
- **ONLINE · 4 PLAYERS, Tag Team**: if your partner's seat is filled by the CPU (or your partner leaves), you play both wrestlers on your team the same way. With four people, everyone still drives their own wrestler.
- Match Setup shows "YOUR TEAM · YOU PLAY BOTH" and the updated tag rules. Tornado Tag keeps a CPU partner (all four are in the ring at once).
- 2 new tests (369 total).

# v0.25.2 — Controller mode (full screen for gamepad players)

- As soon as a controller is used in a match, the game switches to **controller mode**: the on-screen buttons and the top bar disappear and the ring fills the screen (on a phone held sideways the ring is about 30% bigger). This works on phones, tablets and computers.
- **Tap the ring** (or press **SELECT/BACK** on the controller) to go true full screen and hide the browser's own bars. Once full screen, tapping the ring opens the match menu. **START** pauses and resumes as before.
- The match menu now has **FULL SCREEN / EXIT FULL SCREEN**, and on phones **USE TOUCH BUTTONS** to bring the on-screen buttons back. Touching the buttons, pressing a keyboard key or unplugging the controller also returns to the normal layout. The Settings option "Touch controls: On" keeps the buttons on screen.
- Controller tips say "Mash any button to get up sooner" while down.
- 1 new test (367 total). Checked in a browser with a simulated controller: phone sideways and upright, and desktop.

# v0.25.1 — Controllers can kick out

- Pins and submissions on a controller: while you're pinned, held or down, every new press of a face or shoulder button counts as one kick-out tap. Mashing a single button now works, exactly like the on-screen KICK OUT button. Before, only alternating X and Y counted, so mashing A (or any one button) on a phone controller such as the BSP-D11 never escaped. Keyboard rules are unchanged.
- The pin bar and first-match tip say "MASH ANY BUTTON" when a controller is in use; the CONTROLS help explains it.
- 1 new test (366 total). Checked in a browser with a simulated controller: mashing A after being pinned now kicks out; on v0.25.0 the same mashing lost by pinfall.

# v0.25.0 — Real 4-player: online rooms, Tag Team and Tornado Tag

- New mode **ONLINE · 4 PLAYERS**: up to four people, each on their own phone or computer, in one room. The host picks the match type and presses **CREATE 4-PLAYER ROOM**; friends enter the four-letter code and press **JOIN ROOM**. Seats alternate teams — P1 + P3 against P2 + P4. The room shows who has joined and starts by itself when all four are in; the host can press **START NOW** and the CPU fills any empty spots (with unlocked wrestlers nobody picked). Everyone in a room must pick a different wrestler.
- Three match types, all a choice for every room:
  - **Tag Team** — one legal wrestler per side. Get to your own corner (left for P1 + P3, right for P2 + P4) and press **TAUNT** to tag your partner in; their controls take over and your health is saved for when you're tagged back. One pin, submission or knockout wins.
  - **Tornado Tag** — all four in the ring at once. Pinned, submitted or knocked-out wrestlers are eliminated; hit the wrestler who is pinning or throwing your partner to break it up. Last team standing wins (150-second clock; on time, more wrestlers left wins, then more health).
  - **Elimination** — the v0.24 Survivor-style rules with two per side: one-on-one falls, the loser is out and their teammate comes in.
- A level finish in Tag or Tornado (double knockout, or a tied clock) goes to **sudden death**: anyone knocked out returns on 30 health and the clock gets at least 30 more seconds.
- If a friend leaves or their connection stops mid-match, the CPU takes over their wrestler and the match continues; if the host leaves, the room closes for everyone. Wins and losses count for your team toward the game record.
- **TAG TEAM · CPU** and **TORNADO TAG · ALL 4 IN · CPU** to practise solo: you and a CPU partner against a CPU team, picked in Match Setup (two per side). CPU wrestlers tag out when hurt and run in to break up pins.
- HUD: Tornado shows both partners per side with their own health and meter; Tag shows the partner waiting on the apron with their health, and **TAUNT TO TAG** when you're in your corner. Every rail names the player (YOU / ONLINE / CPU · P1–P4). Status line tells you when you're on the apron, waiting for your fall, or eliminated.
- Fixed: the HEAVY / FINISH captions no longer show through the GET UP / KICK OUT button on phones.
- Online protocol bumped to `lunacy-2d-v25` / `LU250` rooms (4-player rooms use `LU250Q-`), so every player needs v0.25.0. 18 new tests (365 total), plus a four-browser end-to-end run of all three match types.

# v0.24.0 — 4 on 4 Elimination

- New modes: **4 ON 4 ELIMINATION · CPU** and **4 ON 4 ELIMINATION · 2 PLAYER**. Survivor-style: one wrestler per team in the ring; a pin, submission, knockout or time-limit loss eliminates that wrestler and the next teammate comes in. The winner stays in with the damage taken plus a 15-point breather and keeps their Lunacy meter. A draw eliminates both; if both teams' last wrestlers go down together they return for a 50/50 sudden-death fall. Last team with a wrestler left wins.
- Team picker in Match Setup: four slots per side, your first slot follows the fighter chosen on the roster screen, all eight wrestlers are always different (picking someone already used swaps them), and SHUFFLE TEAMS fills random teams. Your team and Player 2's use unlocked fighters; the CPU team can include secret fighters, as CPU opponents can elsewhere.
- HUD shows FALL numbers, teammates left as dots and "N LEFT", and ELIMINATED banners with the remaining count. The incoming wrestler's artwork loads during the elimination banner and the next fall waits for it (only the four wrestlers in use stay in memory). Results list the survivors. CPU elimination wins count toward the game win/loss record.
- 9 new tests (347 total).

# v0.23.1 update — Bigfoot maxed out

- Bigfoot's ratings are set to the maximum at Kirk's request: 10/10 Power, Speed, Technique and Toughness (game multipliers 1.20 each, the roster ceiling). The pick screen shows them as USER-APPROVED RATINGS; the approval is recorded in roster-approvals.json. Chokeslam and everything else are unchanged. The roster file is always fetched fresh, so no cache-version bump is needed.

# v0.23.1 — v0.23.0 plus the live-site fixes

- Built on the v0.23.0 archive (Bigfoot, v0.22 arcade-recovery/saved-run stability work) with every fix already live re-applied:
  - Secret fighters: Evil Dead, Violent J, Jeff Lane, DJ Clay and Shaggy 2 Dope are hidden from the picker until the championship belt is won once on this browser (`lunacy-secrets-v1`; older titles unlock at boot). They remain CPU opponents. RESUME ARCADE is not offered for a still-locked fighter.
  - Closer action camera (v0.21.2): fixed 1.2× zoom that pans with both wrestlers on desktop, portrait and landscape; call-outs stay inside the view.
  - JCW roster corrections (v0.21.4): JP Grayson/Tommy Grayson and Atiba/Bruce Wayans artwork swapped back; Ruffo uses his real sheet (shipped as "Yabo" until v0.21.3) with weapon grips; Jacksyn and Tommy Grayson spelled as on jcwlunacy.net.
  - Finished-match reports to jcwlunacy.net for Juggalo Locker badges; date-of-birth gate before the game loads; Lunatics Only lock (jcwlunacy.net, the JCW Lunacy app or a local server only).
- Tests updated for the moved art and secret fighters; the boot tests load the secret-fighter module. Online rooms stay v22 / LU230.

# v0.23.0 — Bigfoot

- Replace Yabo with Bigfoot in the standard 40-fighter roster, using the supplied 31-sheet artwork and 12-effect sound packs.
- Add synchronized close-range chokeslam lift/drop, normal throw breaks, weapon/bare-hand attacks and character-specific vocals/footsteps.
- Keep the other 39 fighter records/media, recovery fixes, wins and earned medals. Record the user’s Yabo removal as an approval override. Migrate saved runs without replaying completed stages; new arcade runs face 39 opponents.
- Update selection counts and online compatibility to v22 / LU230. Retain both complete source packs and reproducible importer/audits.
- 327 automated tests and the release check pass. Full ZIP; no deployment.

---

# v0.21.0 — Evil Dead, 40 fighters

- Add Evil Dead from all 31 supplied source sheets, with a transparent front portrait and atlas. Preserve the original source ZIP and reproducible import/audit tools.
- Normalize left-facing weapon-carry art, retain right-facing walk/run cycles, isolate corner bodies from ropes, match body scale, synchronize weapon contact poses, and align fall/rest/recovery endpoints. Shared combos, bare hands, four common weapons, taunts and top-rope actions are available.
- Use neutral gameplay multipliers and the generic Lunacy Finisher because no ratings or finisher name were supplied. Preserve the approval table and excluded names.
- Expose the 40th fighter on all selection layouts and modes; use v21 / LU210 online rooms so clients without Evil Dead cannot join. Preserve existing saves, rewards and every prior fighter record/media file.
- Retain v0.20.3 dive recovery collision, phone/corner fixes, Alice replacement and DJ Clay portrait. Full ZIP only; no deployment.

# v0.20.3 — Top-rope dive recovery collision

- Fix dives passing through an opponent who starts getting up. Tag natural get-up protection separately so dives connect through the whole recovery transition and score one impact.
- Clear the interrupted get-up protection on a successful dive. Preserve ordinary strike/grab recovery protection, blocks, guard breaks, throw breaks, kickouts and genuine missed-dive damage.
- Add regression coverage for all 39 fighters, both corners/player slots, recovery frame boundaries, powered dives, low-health knockouts and authoritative online snapshots.
- Refresh runtime cache URLs. All artwork, approved roster data, supplied audio, saves and earlier fixes remain included. Full ZIP only; nothing pushed or deployed.

# v0.20.2 — DJ Clay portrait facing

- Replace the side-view selection portrait with the original FRONT standing pose. All portrait surfaces share the correction and image revision.
- Fix the source importer so it saves the front portrait before selecting the side-facing gameplay stance. Preserve the original standing sheet and add a portrait-only rebuild tool.
- Keep every gameplay atlas/animation, Alice’s replacement, the phone corner fix and all other content from v0.20.1. No push or deployment.

# v0.20.1 — Alice Crowley replacement

- Replace Alice's old portrait and atlas with the supplied 26-sheet pack, preserving her roster identity, approved ratings and Uni-Lariat.
- Normalize directional movement, synchronize chair/bat contact poses, add the supplied bare-hand kick, and align fall/recovery endpoints. Adapt missing guitar/trash-can attack art using the new throw poses and measured props.
- Avoid duplicated props on authored carry animations. Add fighter-specific image revisions to refresh Alice on all selection/results and gameplay surfaces.
- Include the original source ZIP, reproducible importer and source audit. Decode-check complete PNGs before replacing playable assets.
- Preserve v0.20.0 gameplay and phone corner/background fixes, the other 38 fighters, sounds, credits and saved progress. Full ZIP only; no deployment.

# v0.20.0 — Weapons, top-rope taunts, superplexes and pole matches

- Separate unarmed-heavy stats from chair attacks. Give weapons distinct damage, reach, guard pressure and knockdowns; track hit durability per weapon so cycling cannot reset it.
- Replace the original nine fighters' fixed floating prop positions with measured pose grips and phase-aligned movement; add clearer weapon shapes and remaining-hit labels. Preserve original source sheets.
- Add interruptible top-rope taunts for 20 Lunacy and a six-second perch limit.
- Add superplexes from either corner, initiated below or above a nearby opponent, for 28 base damage versus normal throws' 17. Use a 0.38-second throw break, fair simultaneous grabs, a continuous lift/flight and a landing recovery.
- Add CPU/local weapon-on-pole modes: continuous retrieval hold, one shared chair, drops/pickups with persistent wear, no free weapon cycling, normal best-of-three falls and alternating pole corners each round.
- Update CPU decisions, contextual phone buttons, controls, HUD, sounds and authoritative online snapshots. New v20 / LU200 rooms isolate changed rules; pole mode is offline.
- Fix the duplicated/stretched portrait arena shown when moving to a corner. Draw one proportional background with the fighters, fit the portrait stage to 4:3, and keep camera scale/centering steady during normal travel and jumps.
- Preserve all 39 fighters, approved stats, supplied music/SFX, replacement credits, championship saves and arcade rewards. Full ZIP only; no deployment.

# v0.19.1 — Replacement championship credits

- Use the newly supplied championship credits PNG unchanged, including Nocturnal Deadhead in Special Thanks.
- Update the readable credit name to Nocturnal Deadhead. Retain the previously requested 3-Zee and Son of Man in the text credits.
- Version the image URL so an older cached credits screen is replaced. The automatic title-win credits and VIEW CREDITS use the same asset.
- Gameplay, all 39 fighters and the v0.19.0 sound integration remain intact. Online rooms stay v19 / LU190.
- Full ZIP only; no push or deployment.

# v0.19.0 — Wrestling sounds and DJ Clay bass attack

- Add the supplied punches, kicks, weapon hits, slams, rope rebounds, landings, footsteps, bells and synthetic grunts. Impacts follow confirmed contact and the weapon used for that attack.
- Synchronize DJ Clay's separate button/charge/blast samples to his existing finisher. Fire the bass on the active frame even on a miss; cancel charge when interrupted or paused. Retain existing attack speed and damage.
- Load 49 samples with three background workers, timeouts, retry backoff and a 16 MiB decoded cache cap. Preserve all 53 original WAV files, including the unused preview and combined attacks.
- Cap sample and procedural playback together at 24 voices, release nodes on completion/pause/mute and apply an effects compressor. Keep footsteps and grunts below primary impacts and retain procedural fallbacks.
- Forward the active-frame cue once to online guests; use v19 / LU190 rooms. Existing saves, fighters, artwork, controls and music remain intact.
- Full ZIP only. No push or deployment.

# v0.18.0 — Tester fixes, shared moves, arcade rewards and touch artwork

- All 39 fighters have bare hands, chair, bat, guitar and trash can; 2 Tuff Tony also has a bottle. The original nine now taunt, climb and dive using their own supplied poses.
- Corrected display names: Abel and Jackson. Stable internal IDs preserve existing saves and source mappings.
- Free movement faces travel. Attacks and blocks turn toward the opponent. Matt Cross/Steven Flowe locomotion and jump scales are adjusted; Vito uses full-size airborne poses. Matching fall/rest endpoints avoid size pops. Tony and Kerry use backward body rotation for face-up back bumps and pins, without the inverted fall frames.
- Down + HEAVY commits to a guard counter. HEAVY in the air is an air strike. Both use the fighter's own strike/kick art. A confirmed HIT → HIT → HEAVY chain ends in a knockdown. Blocks and whiffs retain recovery; no infinite chain.
- Arcade rewards per fighter: Easy bronze/Lunacy Survivor, Normal silver/Roster Wrecker, Hard gold/Lunacy Legend. Each medal adds a portrait frame; all three earn a Triple Crown frame. Achievements save locally. Arcade runs themselves remain single-session runs; championships retain their existing checkpoints.
- Taller portrait ring, shorter landscape HUD, safe-area/fullscreen handling, and a stable camera envelope during normal jumps. Browser bars and rotation recompute the layout without repeated canvas clearing.
- Stronger, throttled vibration on supported devices; gesture activation, a TEST VIBRATION button, and explicit unsupported/declined feedback. Unsupported browsers cannot be made to vibrate by game code. See [MDN Vibration API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate).
- Supplied touch-control sheet used unchanged through CSS regions: D-pad, HIT/HEAVY/FINISH, contextual GRAB states and recovery. Weapon names, finisher charge and escape progress stay live. The original functional controls remain the fallback if this optional artwork fails to load.

Full source plus playable `dist` are included. No push or deployment. If regenerating character atlases, run `python3 tools/apply_tester_fixes.py` after the older extraction/repair passes, then `npm test` and `npm run check`.

# v0.17.0 — 39 fighters

- Add Josh Bishop, Ring Rat and The Green Phantom from the three supplied packs, retaining all existing roster slots and assets.
- Apply the approved ratings and finishers from the supplied roster table. Green Phantom retains the generic finisher because the table leaves it blank.
- Remove sheet headers/scenery, isolate overlapping weapon poses, normalize facing, align locomotion to the torso, and keep fall/recovery endpoints consistent.
- Add a seventh phone roster page. All three additions work as players/opponents, championship contenders and online host/guest selections.
- Use v17 / LU170 online rooms to keep the expanded roster separate from older clients. Existing championship saves remain compatible.
- Preserve faster gameplay, stability settings, supplied branding, audio and championship credits. Full ZIP delivery only; no deployment.

# v0.16.0 — Combat, stability and championship payoff

- Rope rebounds, smoother grapple lifts, tuned impact stops and hurt reactions.
- Rating-based CPU fighting styles and finisher reach/damage tradeoffs; technique-based guard recovery. Approved roster data is preserved.
- Procedural impact, mat, rope, bell, referee-count and crowd effects; separate audio mix controls with bounded, disposable audio voices.
- Automatic supplied championship credits after the title win, accessible credit transcript, celebration cue and continued title defenses.
- Contextual first-match guidance with persistent completed lessons and reset/disable controls.
- Earlier artwork eviction, stale decode cleanup, image timeouts, optional-art retry backoff, and sustained-render-load adjustment.
- Online v16 / LU160 rooms isolate the changed gameplay rules. Championship saves remain compatible.

# v0.15.3 — Pause and time-limit artwork

- Added supplied PAUSED artwork to offline pause menus, sized for desktop and phones.
- Added supplied TIME OUT! artwork to rounds ending at the time limit.
- Preserved online menu/disconnect messages, all 36 fighters, and existing gameplay.

# v0.15.2 — Supplied game artwork

- Added the supplied championship belt to title wins and successful defenses.
- Added REVERSAL! and SECOND WIND! event banners, with readable backing and player/meter labels below the HUD.
- Added the selection artwork as an ornamental frame around the working roster and controls.
- Preserved all 36 fighters and animation repairs. Original supplied PNGs are unchanged.

# v0.15.1 — Full-roster animation audit

- Review all 36 fighters and correct backward-facing poses, run jitter and weapon-carry facing.
- Fix Tony fall/rest states, Big Vito jump poses, Flowe KO, Bronson dive order and front-fall landings for Atiba, Tommy and Jacksyn.
- Match older fighters’ front knockdown poses to their face-down recovery.
- Use Matt Cross’s intact strike for unarmed heavy instead of clipped kick artwork.
- Preserve ratings, move damage/timing, supplied art/audio and Championship mode.
- DJ Clay selection-screen issue remains unconfirmed pending a screenshot.

# v0.15.0 — Championship mode

- Add a five-match solo title chase, unique opponents, rotating arenas, a belt presentation and repeatable title defenses.
- Save separate campaigns and title/best-defense records for each fighter and difficulty on this browser. Resume the current match after leaving; retry road losses and begin a fresh chase after losing the belt.
- Validate saved data, preserve session progress when storage fails, and reject duplicate or superseded match results.
- Add setup progress, match labels, contextual result actions and controls instructions.
- Keep all 36 fighters, approvals, supplied assets, combat rules and online v14 / LU140 compatibility.

# v0.14.0 — Reversals and comeback moments

- Add timed strike reversals using the existing block control: 0.12-second timing, 1.2-second attempt cooldown, 20 guard minimum, 0.32-second attacker stagger and 12 Lunacy reward.
- Retain ordinary held guard, recovery commitments, and existing finisher/grapple/dive counters.
- Add Second Wind once per fighter per round: opponent damage leaving 1–30 health grants 25 Lunacy and 20 guard, with caps and no healing or interruption of hit reactions. KO and missed-dive self-damage grant no boost.
- Show readable player-specific notices below the HUD in all three layouts, plus short sound cues and optional phone vibration.
- Preserve fresh block input edges across keyboard, touch, gamepad and online play; synchronize new state/events with v14 / LU140 rooms and updated module URLs.
- Retain 36 fighters, roster approval exclusions, all 98 asset files, the faster pace and running attacks, steady HUD rails and phone performance changes.

# v0.13.0 — Faster matches and roster approval record

- Increase travel speed by 12% and shorten run buildup to 0.38 seconds; keep movement animation cadence aligned.
- Shorten attack startup/recovery by 10%, retain active contact windows and damage, and align touch HIT repeat with the new recovery.
- Add a running HEAVY lunge using existing controls, with normal damage, full recovery on a miss/block, and a localized RUNNING HIT cue.
- Shorten the post-round result pause from 3.0 to 2.4 seconds. Keep the match clock, opening countdown, throw breaks and pin escape timing.
- Record the user's complete 38-entry approval table and add a release check for NO exclusions and supplied ratings/finishers. HollyHood Haley J, Luigi Primo and Sophia Rose remain excluded; none was in the baseline. Keep 36 existing fighters, without marking unlisted fighters newly approved.
- Isolate the new gameplay with v13 / LU130 online rooms and refresh module URLs to prevent stale engine imports.
- Preserve all character artwork, the steady HUD rails, reduced shake, phone layouts and performance fixes.

# v0.12.1 — Screen flicker correction

- Use synchronized canvas presentation and repaint without an intermediate clear.
- Keep opaque HUD rails fixed at the top and bottom in desktop, portrait and landscape layouts.
- Remove the whole-screen finisher flash and limit hit shake; retain character animations and local impact effects.
- Apply phone viewport resizing and repainting in the same animation callback.
- Keep all 36 fighters and v12 / LU120 multiplayer compatibility.

# v0.12.0 — 36 fighters — September 17, 2026

- Added DJ Clay, Jeff Lane and Shane Mercer from 92 supplied sheets.
- Added DJ Clay's Bass Blast art with charge, contact and recovery timing; existing finisher balance is retained.
- Filled the sixth portrait page and expanded online bounds with v12 / LU120 compatibility.
- Added Shane Mercer's published ratings; DJ Clay and Jeff Lane remain unlisted.
- Preserved the original 33 roster entries, artwork, phone layouts and stability changes.

# v0.11.0 — 33 fighters — September 16, 2026

- Added Atiba, JP Grayson, Tommy, Shaggy 2 Dope, and Jacksyn from 148 supplied sprite sheets.
- Added six-page phone selection, roster validation, and v11 / LU110 online compatibility.
- Preserved prior stability fixes, branding, and the original 28 fighters.
- Added four published ratings; Shaggy remains explicitly unlisted.

# v0.10.1 — Stability and performance — September 16, 2026

- Load announcement banners and combat effects on demand instead of decoding every optional PNG before the first match.
- Release evicted fighter/arena image sources, ignore stale decode completions, and bound particle/popup queues during event bursts.
- Catch recoverable simulation/render faults, pause safely with a restart action, and handle canvas context loss/restoration.
- Cache the HUD gradient and preserve the complete 28-fighter roster, online protocol, and supplied artwork.
- Validation: 164 automated tests pass; static checks pass. No physical-device or live-browser performance claim.

# v0.10.0 — Krule and Jeeves

- Expanded the roster to 28 with Krule and Jeeves, using all 59 supplied source sheets. Existing 26 roster slots and their assets are preserved.
- Integrated reviewed portraits, four weapon types, movement, attacks, lifts, throws, pins, recoveries and rope moves. Krule's missing thrown-victim sheet is covered by his own lifted, tumbling and face-up landing poses.
- Added exact JCW website ratings. Jeeves uses the listed Heads Bangers Balls finisher; Krule retains the honest unlisted-finisher presentation.
- Extended phone and desktop selection; the fifth portrait page contains all four recent additions.
- Isolated older online clients with protocol v10 and the LU100 namespace.

# v0.9.0 — 26 fighters

- Added Steven Flowe and EC3 from all 60 supplied sheets, with reviewed transparent sprites, portraits, four weapons, throws, pins, falls, and rope animations.
- Added their exact JCW website ratings and named finishers.
- Extended phone and desktop selection to 26; portrait page five contains the two new fighters.
- Updated online bounds and isolated incompatible older rosters with v9 / LU90 rooms.
- Preserved existing roster slots, assets, UNLOCKED branding, and phone/gameplay refinements.

# v0.8.1 — Phone roster and setup — September 13, 2026

- Added clearly counted roster pages: six fighters on portrait phones, eight on smaller landscape/tablet screens, twelve on desktop. The direct native picker contains all 24 names.
- Split phone selection and setup into explicit FIGHTERS / MATCH SETUP panels; preserved selection when browsing pages or rotating the phone.
- Replaced clipped/nested selection scrolling with normal page flow and removed reliance on :has for selection height. Restored phone stat bars, added 16px select text and smaller-screen card sizes, and constrained portrait ring width by available height.
- Released inactive fighter and arena image references only after the next match loads. The previous match remains drawable during loading; online preparation uses the same policy.
- Added fresh roster requests and versioned entry/style URLs. Updated static asset checks to include references with URL queries.
- All 142 tests pass. New tests cover every fighter through pages/direct selection, rotation, opponent preservation, and cache retention through an arcade run. Asset/module checks and HTML nesting pass. Browser/physical-device layout and performance remain unverified.
- ZIP delivery only; no repository push or deployment.

---

# v0.8.0 — Gameplay refinement — September 13, 2026

- Added confirmed HIT → HIT → HEAVY chains with a three-hit limit, reduced follow-up damage, readable combo counts, and counter-hit feedback. Whiffs, blocks, heavy swings, and finishers keep recovery commitments.
- Smoothed acceleration into running and reset run buildup after attacks, guard, knockdowns, and holds. Fixed airborne attack recovery poses and first-legal-frame defense/wakeup input.
- Made simultaneous grab attempts break immediately; expanded the manual throw-break window to 0.28 seconds and added a device-specific cue. Prevented grabs during hitstun.
- Delayed guard regeneration after contact and made dives correctly break depleted guard.
- Made pins wait for the landing pose, retained buffered submission modifiers, added rope breaks, and added manual hold release with matching phone labels.
- Improved CPU spacing and intentional repeat attacks. Updated online room/protocol versions and guest feedback for the refined rules.
- Retained the exact 24-fighter roster, website stats, and all 73 existing asset files. Added GAMEPLAY.md and a reproducible native rendering review tool.
- Validation: 136 tests pass, including 72 complete CPU matches across all fighters/difficulties. Static asset/module checks pass. Six native-canvas gameplay scenarios reviewed. Interactive browser preview was blocked; no fresh live Firebase or physical-device claim. ZIP release only.

---

# Changelog

## 0.7.2 — Hokane

- Add Hokane as fighter 24, retaining all previous fighter IDs. Use the website’s 8 / 6 / 6 / 8 ratings (Power / Speed / Technique / Toughness), checked September 13, 2026. Its blank finisher field retains the generic Lunacy Finisher.
- Map all 31 supplied sheets: ten walking poses, six consistently facing running poses, all four weapons and carries, lifting and being lifted, throwing and being thrown, pins, recovery, both front-fall variants, back falls, taunts, victory, defeat, and KO.
- Add six usable corner-climb poses, a separate rope setup, five entrance poses, four jump poses, and two dives. Exclude the first back-view climb pose because a printed post occludes it.
- Separate touching attack bodies, printed shadows, scenery, and headings. Use Hokane’s forward throw pose for unarmed contact and guitar contact, with a guitar isolated from Hokane’s own sheet. Use the clean bat ready pose for the last recovery frame where crossed weapons obscure the source figure.
- Advance rooms to `LU72-`, protocol `lunacy-2d-v7`; both clients need v0.7.2. All 23 prior fighter definitions, stats, and prepared assets are preserved.

Validation: 114 automated tests pass; static checks cover 24 fighters, 2,418 animation entries, six arenas, and both music choices. Actual Match/Renderer output and detailed prepared sprites were visually reviewed. Hokane’s host/join and snapshot cases pass the in-memory Firebase-shaped transport tests. No fresh interactive browser or live Firebase test; no GitHub deployment.

## 0.7.1 — Father Bronson

- Add Father Bronson as fighter 23 with his exact website ratings (Power 8, Speed 6, Technique 7, Toughness 8) and The Red Bloom finisher label. Arcade Run now has 22 opponents.
- Map 35 supplied sheets to 32 used sources and three explicitly reviewed alternates. Preserve walking/running, elbows, kicks, jumps, four weapons/carrying cycles, lifts/throws, pins, recovery, taunts/victory, exhaustion, entry, and corner climbs/dives.
- Isolate the kicker from a printed opponent, separate touching bat/throw bodies, remove floor lines and captions, and preserve the alternate back-fall art for left-facing fighters. The paired grapple sheet is replaced by intact tie-up preparation from the second lift source.
- Adapt the missing chair attack with Bronson's own lift/throw poses and his supplied chair. Repair overlapping guitar contact with his throw pose and the existing isolated guitar prop, with a character-specific grip alignment.
- Preserve all prior 22 fighter definitions and prepared assets byte-for-byte. Update online rooms to `LU71-` and protocol `lunacy-2d-v6`; both clients need v0.7.1.

Validation: 110 automated tests pass; static checks validate 23 fighters and 2,264 animation entries. Actual-engine sprite reviews completed. Father Bronson hosts/joins through the Firebase-shaped test transport. No fresh live-service or interactive phone-browser check; no GitHub deployment.

## 0.7.0 — Kongo Kong and website ratings

- Add Kongo Kong as fighter 22 with a 21-opponent arcade ladder. Map all 29 supplied files; the second guitar sheet is a byte-identical duplicate, explicitly recorded in the audit.
- Integrate elbows, kicks, all four weapons and carrying cycles, lift/throw, pins, taunts, directional falls, recovery, seven corner-climb poses, five entry poses, and two airborne dive poses. Use running for ordinary unarmed walking and a rotated intact body when lifted/thrown, because separate sheets were not supplied.
- Correct touching bat panels, a false falling-header crop, elbow facing, and printed impact sparks. Keep Kongo's original intact guitar contact.
- Show exact Power, Speed, Technique, and Toughness ratings from jcwlunacy.net, retrieved September 13, 2026. Apply ratings to gameplay for 21 matched fighters. Preserve Violent J's prior balance because he has no entry in the website stats table. Use listed finisher names; unlabeled moves retain a generic Lunacy Finisher.
- Increase grapple damage with Technique; Power, Speed, and Toughness control damage, movement, and resistance. Document the game's rating conversion separately from the website data.
- Use rooms `LU7-`, protocol `lunacy-2d-v5`; both players need v0.7.0. Retain all existing fighter IDs and artwork.

Validation: 106 tests and static checks pass. Kongo was visually reviewed in actual-engine renders; online host/guest transport passes. Interactive preview access was rejected, so no new phone-browser or live Firebase test is claimed. Complete ZIP only; no GitHub deployment.

## 0.6.0 — Expanded roster, combat artwork, and console startup

- Add Sally Boy, Big Vito, Bruce Wayans, Alice Crowley, and Ruffo: 21 playable fighters and a 20-opponent arcade ladder. Able(1) is an exact duplicate of the earlier Able source.
- Map all 340 unique supplied fighter sheets, with explicit filename corrections, individually reviewed rope/throw regions, complete guitar-contact bodies, and Ruffo's extra recovery/KO states. Preserve the previous 16 fighter definitions and images byte-for-byte.
- Add all five announcement graphics and all four combat-effect sheets (36 frames). Contact, blocks, slams, landings, pinfalls, kick-outs, finishers, tap-outs, and player victory trigger their matching artwork.
- Add submissions with Down + GRAB near a downed opponent; alternate strike/heavy or tap ESCAPE to escape. Normal GRAB keeps three-count pins. Synchronize hold type and escape events online.
- Restyle the opening and selection screens with the supplied Lunacy graffiti art, neon colors, wrestler portraits, and clear phone targets.
- Add the four supplied startup logos: Creaso·Norse emblem, Creaso·Norse wordmark, JCW hatchet, and Psychopathic Records. PRESS START unlocks the theme music and original synthesized arcade chime; the 4.4-second intro can be skipped. Reduced motion shows a static logo layout.
- Start the supplied JCW theme on PRESS START. Preserve mute/track preferences and resume music without resetting its position.
- Use rooms `LU6-`, protocol `lunacy-2d-v4`; both players need v0.6.0.

Validation: 100 automated tests pass. Visual reviews cover all five added fighters in the actual renderer. Live browser clients connected through the original Firebase service with Alice Crowley and Ruffo; movement, guest attacks, health/meter synchronization, and host-room closure were observed. See TESTING.md for exact browser/audio scope. No GitHub deployment included.

## 0.5.1 — Caleb Konley

- Add Caleb as the sixteenth fighter using all 28 supplied source sheets across the action families. Arcade Run now has fifteen opponents.
- Integrate elbows, kicks, all four weapons, carried movement, taunts, throws, pins, jumps, rope climbs/dives, directional falls, recovery, and both kneeling variants.
- Remove an isolated impact spark from the elbow sequence, preserve wrist tape in rope poses, adapt the clipped guitar contact with an intact body, and maintain body scale during defeat.
- Keep all existing wrestler IDs and artwork stable; allow targeted asset rebuilds without dropping earlier audit entries.
- Use a four-by-four desktop roster, accept Caleb in multiplayer, and keep incompatible clients in separate rooms (`LU51-`, protocol `lunacy-2d-v3`).

Validation: 89 automated tests and static checks pass. Caleb was reviewed in the actual renderer and played in browser Practice using arrow movement and touch attacks. His online host/guest selection and snapshots pass transport tests; the real Firebase connection was not retested for this character-only update. No deployment included.

## 0.5.0 — New wrestler artwork and complete action families

- Integrate Able, Dani Mo, Facade, J-Rod, Matt Cross, and Vincenzo from the six new sprite archives; keep the original nine wrestlers. Replace matching IDs on repeated asset builds.
- Map all 168 source sheets to action families, with reviewed transparent silhouettes and anchors. Correct source-facing differences, touching poses, rope backgrounds, and clipped guitar contact panels.
- Add running; four selectable weapons and carried-weapon movement; guitar breakage; interruptible meter-building taunts; both corner climbs, safe dismounts, dives, blocked/missed dive recovery, and powered dives.
- Use dedicated falls, exhaustion, lifted/thrown poses where supplied, kneeling defeats, entry poses, and victory animations. Draw the active attacker above the defender so contact is visible.
- Add phone WEAPON and TAUNT buttons, contextual CLIMB/DIVE, automatic running, equipment labels, and portrait/landscape layouts. Preserve arrow-key/D-pad movement and all existing escape mechanics.
- Expand the roster grid and arcade run to fifteen fighters / fourteen opponents.
- Extend the original Firebase integration to new inputs, equipment, poses, and timing. Isolate compatible matches under `LU5-` and protocol `lunacy-2d-v2`.

Validation: 88 automated tests, static checks, all six fighters visually reviewed in the renderer, four browser viewport sizes, and a real Firebase host/guest room with equipment, guest damage, taunt/meter updates, and clean room closure. Physical-device and latency limits are recorded in TESTING.md. This ZIP has not been deployed.

## 0.4.0 — Original Firebase multiplayer restored

- Reuse the supplied JCW Firebase project and the original create-room, join-room, and atomic Quick Match design.
- Adapt host-controlled simulation and interpolated guest snapshots to the current engine. Sync fighters, arena, health, meter, animation, grapples, pins, timer, rounds, and results.
- Preserve ordered button presses across delayed/coalesced packets; ignore duplicate inputs and release stale movement.
- Both online players use arrow keys or their own touch/gamepad controls. Joining players get their own PIN / BREAK / KICK OUT and finisher state.
- Wait for both clients to load artwork; reserve guest seats atomically; clean up owned rooms and listeners; show connection-loss feedback. Online menus keep the shared match running.
- Separate new-engine rooms and matchmaking from the incompatible legacy wire format. Existing Firebase rules and unrelated data are unchanged.
- Fix a real Firebase cold-cache transaction issue found during browser testing, and support browsers without crypto.randomUUID.

Validation: 71 automated tests and static checks pass. Two live Firebase browser clients completed room-code joining and Quick Match; movement, health/meter updates from touch attacks, and leaving were observed. Physical phones and long-distance latency remain untested. No GitHub deployment is included.

## 0.3.1 — Browser testing and attack pose fixes

- Replace HIT’s crouch-and-overhead-lift sequence with selected forward-hand poses, recoil, and a return to the original stance for all nine wrestlers. Existing atlas pixels are preserved.
- Correct Willie Mack’s reversed throw sheet and attack body scale. Remove detached dust-only entries from Cokane’s and Yabo’s throw sequences.
- Hold chair contact art throughout the combat engine’s active damage window for both four-frame and five-frame sheets.
- Move pause into the top controls so it cannot cover the wrestlers; keep phone header buttons reachable.
- Fit the ring and optional touch deck together on desktop/tablet screens.
- Add an opt-in local browser QA fixture (`npm run dev`, then `/__qa__`) with viewport sizes and timed keyboard inputs. `npm start` serves only the game.

Validation: 54 automated checks and static asset/module checks pass. Desktop-browser layout and gameplay checks completed; physical-phone feel, audio output, haptics, and controller hardware remain unverified. See `TESTING.md`.

## 0.3.0 — PC and phone controls; legacy content recovery

- Player 1 now uses arrow-key movement plus Z / X / C / V actions. J / K / L / U remain aliases. Local Player 2 uses WASD with F / G / H / R; 1 / 2 / 3 / 0 remain action aliases. Solo WASD still controls Player 1.
- Rebuilt the phone controls as a sliding cross-shaped D-pad and larger two-column action pad. Diagonal motion, multi-finger input, a neutral center, drag-out release, and pointer cancellation are handled by the input adapter.
- Optional touch HIT repeat; other attacks still require fresh taps.
- Contextual GRAB / PIN / BREAK, a finisher charge/readiness display, and a single repeatedly tapped GET UP / KICK OUT button. Pin escape still runs through the combat engine’s alternating-input rules.
- Portrait camera follows the fighters with a closer view and larger HUD; landscape reserves side rails for the controls. No forced orientation. Help/pause dialogs fit the viewport and hide the touch deck.
- Added Practice with a passive opponent, unlimited time, full meter, and resets after KO/pinfall.
- Added optional touch vibration, saved control/music preferences, and an always-show touch-control setting.
- Load arena artwork on demand instead of fetching every arena at startup.

### Recovered from `LUNACY_REBUILT_CLEAN(2).zip`

| Source material | Integration |
|---|---|
| `jcw_intro_theme.mp3` | Selectable JCW theme; existing Fight Club music also available |
| `ui/arena_funhouse.jpg` | Funhouse arena, framed to our fighting lane |
| `ui/arena_lunacy.jpg` | Lunacy Outdoors arena, framed to our fighting lane |
| Legacy wrestler metadata | Six existing fighters’ finisher names in selection and activation banners |
| Contextual wrestling action design | Phone GRAB / PIN / BREAK and recovery controls adapted to our engine |
| Existing arena artwork | Corrected labels: arena 2 is Madhouse; arena 3 is Rusted Warehouse |

The legacy ZIP includes additional characters with placeholder/recolored bodies, low-resolution art, a different movement model, rope/weapon systems, and Firebase networking. Those systems require their own integration and were not imported into this update. Existing character atlas pixels are unchanged. Named finishers retain the current common attack animation.

Validation: 51 automated tests and static asset/module checks pass. This update has not been browser/device playtested or deployed to GitHub.

# Changes

## 0.2.1 — GitHub Pages root entry

- Add a root `index.html` that opens the existing game in `dist/index.html`.
- Add `.nojekyll` and instructions for publishing from `main / (root)`.
- Preserve the existing Actions deployment workflow and all game files.

## 0.2.0 — Refinement

- Retain fast keyboard and touch taps between simulation frames. Add a 160 ms action buffer near recovery and preserve input during impact freezes.
- Resolve simultaneous strikes fairly, including double knockouts.
- Apply knockback over time instead of snapping positions. Keep standing fighters separated at the ring edges.
- Remove attacker teleportation from corner grapples. Ease the opponent into the grab, rotate the intact sprite during the lift, and throw inward from corners.
- Add a 220 ms throw-break window using the grapple button; CPU throw-break decisions follow difficulty.
- Ease into pin positions and push apart on kick-out. Require genuine alternating escape inputs; pressing both buttons together does not advance escape. Remove duplicated CPU escape contributions.
- Finish an active throw or pin before resolving an expired timer. Clear airborne/unfinished moves at round end.
- Anchor weapon animations at the feet, reverse walk cycles during retreat, and add subtle grounded idle breathing.
- Align attack poses with impact timing. Improve finisher feedback and health damage trails while keeping the HUD stable during arena shake.
- Show an opponent preview, winner portrait, and device-specific control reminders.
- Retain controller player assignments after disconnection and pause safely. Improve modal focus, disabled touch state, short taps, held-input clearing, and music resume behavior.
- Move landscape touch controls beside the scaled ring so buttons do not cover the match.
- Reuse image loading requests for mirror matches and reset effects between matches.
- Pass 38 automated engine, input, and renderer tests, plus syntax, UI-reference, atlas-bound, and foot-anchor checks.

Browser/device playtesting remains pending. The prepared artwork is retained; no new character artwork or roster changes were introduced.

## 0.1.0 — Initial playable build

Nine wrestlers, four supplied arenas, CPU/local versus/arcade modes, chair attacks, throws, pins, finishers, keyboard/touch/gamepad controls, audio, and GitHub Pages setup.
