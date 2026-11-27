# Antheon — design

Working name: Antheon (ant + pantheon). Entry for #BuildHybridAI 2026 (Devpost, Web/Chrome track).
Deadline: **Mon 30 Nov 2026, 23:00 CET** (14:00 PT). Target: submitted by 20:00 CET.

## Intent

A browser ant farm where ~50 tiny ants treat the player's mouse cursor as an erratic sky-god and every
word typed into the "Sky Altar" as a sacred stone tablet falling from the heavens. A small on-device
model plays the Ant High Priest, reacting to every event instantly. A big cloud model writes the
colony's history at the end of each era and moves it into a new age.

Why: it is a fun, memorable hackathon entry whose hybrid split is natural, not bolted on.
- **On-device (Gemini Nano in Chrome)** handles the frequent, small, instant work: dozens of one-line
  priest reactions a minute. Locally they are free, fast and unlimited; in the cloud they would lag and
  cost money per call.
- **Cloud (Gemini)** handles the rare, heavy work: a coherent chronicle written from 5 minutes of logs,
  which a small model does badly.

Judging criteria: technical implementation, design, potential impact, quality of the idea. "Impact" is
the weak spot; the entry bets on idea, design and technical execution.

## Goals

- A delightful toy with progression: no winning or losing; poke, type, watch, unlock ages.
- The AI **drives the simulation**: every priest reply carries an action the ants actually perform, and
  every era unlocks a visible monument.
- Hybrid is visible live: each priest line shows a badge for which model answered (local or cloud),
  using what the SDK reports, never guessed.
- Works offline: the priest keeps working on-device; eras wait and resolve when the connection returns.
- Graceful fallback: on a machine without Nano, the priest answers from the cloud (badge shows it).
- Hosted demo, public repo (MIT), ≤3 min YouTube video (unlisted is fine), Devpost write-up.

## Non-goals

- Win/lose conditions, scoring, multiplayer, accounts, leaderboards.
- Firestore or any server of our own (Firebase Hosting + AI Logic + App Check only).
- On-device inference on phones (Chrome on mobile has no Nano; mobile just uses the cloud fallback).
- Sound (stretch only, if Sunday has time).
- Saving progress across devices.

## Anti-goals (failure even if it "works")

- AI that only narrates while the ants behave the same regardless.
- Faking on-device inference, or a badge that doesn't come from the SDK's reported source.
- The simulation freezing or stuttering while waiting for a model.
- Any real-world religion, deity or scripture. The faith is entirely ant-made.
- Needing a paid plan, a card, or a trial.

## Constraints

- Free tier only: Gemini Developer API backend (no billing). App Check required (debug provider
  locally; reCAPTCHA Enterprise provider for the hosted site: classic v3 keys can no longer be created, and the
  Enterprise free tier covers 10,000 checks a month without billing).
- On-device needs desktop Chrome 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`
  enabled and the model downloaded. Judges without this get cloud fallback automatically; the README
  explains how to enable on-device.
- On-device supports **single-turn only** (no chat) with JSON schema output. Every priest call is one
  self-contained prompt.
- `initializeDeviceModel()` must run after a user click: the "Found the colony" start button does it.
- Dev in Docker (node container runs Vite); Chrome on the host in a separate, deletable profile.
- Solo, built mainly Sat 28 Nov (~10–12 h), polish Sun, video and submit Mon.

## Approaches considered

1. Plain TypeScript + canvas: fewest parts, nothing to learn.
2. PixiJS: easier glow/particles, one extra library.
3. **Phaser 3 + TypeScript + Vite (chosen by the user).** Built-in scenes, particles, tweens and input
   handling help the "design" score; the extra weight is accepted. Physics engine not required (simple
   steering), Arcade physics only if it saves time.

## Design

### World (my call; can change)
Side-view ant-farm cross-section, 16:9. Top ~30% is sky (the god's realm, where the cursor "lives"),
then a surface strip where shrines and monuments rise, then soil with a nest and tunnels below. Warm,
hand-drawn-looking style drawn with Phaser graphics/simple sprites. Tablets fall from the sky and land
on the surface.

### Ant simulation (deterministic, no AI)
~50 ants with simple steering and a state machine: `wander`, `forage`, `flee`, `worship` (gather and face
the cursor or a tablet), `build` (carry grains to a site), `mourn` (circle a fallen ant), `heresy`
(crowd a tablet and break it), `celebrate`. Ants react **physically and immediately** to events
(reflexes), before any AI reply arrives. The priest's action then sets the colony-wide behaviour for the
next few seconds.

### Player events
- `cursor_near`: cursor enters the surface/sky zone close to ants.
- `cursor_shake`: several rapid direction reversals within ~1 s.
- `cursor_rest`: cursor still for >3 s over the surface ("the god rests here").
- `squish`: click on an ant, which dies with a small splat (ants mourn).
- `tablet`: text typed into the Sky Altar input; on Enter (or every 10 words) a tablet with those words
  falls and lands.

### Priest (on-device first)
- Model instance with `InferenceMode.PREFER_ON_DEVICE`.
- One request in flight at a time. Events arriving while busy are coalesced (latest event plus counts,
  e.g. "3 shakes, 1 squish"), so the queue never grows.
- Prompt (compact): current age name, colony mood, last 3 priest lines, the event(s).
- JSON schema output:
  `{ speech: string (≤140 chars), action: enum[flee, worship, build_shrine, mass_prayer, declare_heresy,
  celebrate, mourn, ignore], target?: enum[cursor, tablet, nest], moodDelta: integer -2..2 }`.
- Every reply is validated. Invalid or failed → a canned line from a small local table, action `ignore`,
  badge "fallback".
- The badge (local / cloud / fallback) comes from the SDK's reported inference source. The Firebase
  hybrid web docs (updated 2026-11-18) confirm that the response reports whether on-device or in-cloud
  inference was used, and that JSON schema output works on-device.
- **Cloud quota guard (my call):** when the priest is answered by the cloud, at most one priest call
  every 6 s per player; in between, ants still react with reflexes and events keep coalescing. On a quota
  error (429), the priest switches to canned lines (badge "fallback") for 60 s, then retries. Era calls
  take priority: a priest call never starts while an era request is in flight.
- Priest lines appear as speech bubbles over the priest ant and in a scrolling log panel with badges.

### Eras (cloud)
- Separate model instance with `InferenceMode.ONLY_IN_CLOUD`.
- An era ends every 5 minutes. Demo controls, clearly labelled as such: URL param `?era=60` for 60-second
  eras, and a key to end an era immediately (for recording the video).
- Input: the era's event log and priest lines (capped to a fixed size).
- JSON schema output: `{ title, chronicle (≤250 words), ageName, unlock: enum[a fixed list of ~6
  visuals: paperclip_monument, sugar_temple, leaf_banners, crumb_pyramid, tunnel_cathedral, cursor_idol],
  prophecy (one line) }`. The model names the age freely; the visual comes from the fixed list so the
  game can always draw it. Each unlock is used once until the list runs out, then they repeat with
  variations.
- Shown as a scroll overlay; the ants keep living behind it. The new monument is built by the ants over
  the next ~30 s (`build` behaviour), then stands.
- Offline: the era is queued ("The scribes await a sign from the heavens") and resolved when online.
  The game keeps running meanwhile.

### Degradation table
| Situation | Priest | Eras |
|---|---|---|
| Nano available, online | local | cloud |
| Nano available, offline | local | queued until online |
| No Nano, online | cloud (badge shows it) | cloud |
| No Nano, offline | canned lines (badge "fallback") | queued |

### HUD
Current age, era countdown, colony mood, priest log with badges, chronicle archive (past eras),
Sky Altar input. A small status chip shows: on-device model ready / downloading (with %) / unavailable.

### Sky Altar content (my call)
Three layers, all cheap: the prompts tell the priest to treat any word as an ant-made concept and never
reference real-world religions; Gemini's default safety settings stay on, and a blocked reply counts as
"fallback"; a small client-side blocklist hides slurs on the tablet itself (shown as "~~~ illegible ~~~")
before the text is drawn or sent.

### Devices (my call)
Desktop-first (on-device AI only exists on desktop Chrome anyway). On phones and tablets the game loads
and doesn't break: tap = squish, the Sky Altar works, the cursor gestures simply don't happen, and a
small notice says "best on desktop Chrome". No portrait layout or touch-specific gestures.

### Persistence
Ages, chronicles and monuments saved to localStorage (wrapped in try/catch; the game works without it).
A "new colony" button resets.

### Firebase
Firebase AI Logic (Gemini Developer API backend), App Check, Firebase Hosting. No other services.

### Testing
Vitest unit tests for: shake/rest detection, priest-reply validation, the coalescing request queue,
the era scheduler and its offline queue, unlock selection. Manual check in real Chrome with Nano (and
once with the flag off to see cloud fallback, and once offline).

## Deliverables

Public GitHub repo (MIT) with README (setup, how to enable on-device in Chrome, architecture sketch),
hosted URL on Firebase Hosting, ≤3 min video in English, Devpost description stating what runs where
and why.

## Left to the builder

Art and animation details, exact prompt wording, tuning numbers (ant count, timings, thresholds),
file/module layout, which cloud Gemini model to use (the SDK default fallback is fine unless it's
weak at the chronicle).
