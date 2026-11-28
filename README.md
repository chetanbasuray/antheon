<img src="public/icon.svg" width="96" alt="An ant with a halo worshipping a giant mouse cursor" align="right">

# Antheon

A browser ant farm where about 50 tiny ants worship your mouse cursor as an unpredictable sky-god, and every
word you type into the **Sky Altar** falls from the heavens as a sacred stone tablet.

- An **on-device** model (Gemini Nano in Chrome) plays the Ant High Priest. It reacts to everything you do,
  instantly, and each reply carries an action the ants actually perform: flee, worship, build a shrine, mourn,
  declare heresy, celebrate.
- Every 8 to 12 priest lines go up to the **cloud** (Gemini), which turns them into a **gospel**: a title, a short
  scripture and a commandment. The gospel falls from the sky as a banner, and the priest follows the commandment
  from then on. Lines spoken offline wait and go up together when the network returns.
- A second **cloud** model acts as the colony's scribe. Every 5 minutes it reads everything that happened in
  that era, writes the chronicle, names the new age and picks a monument, which the ants then build on the surface.

- **Sigils:** drag in the sky to draw a sign. The on-device model is shown a picture of it and reads the omen
  ("a radiant star-sigil…"). This is image input to Gemini Nano, running locally.
- **Prophecies** carry forward: each chronicle ends with one, the priest hears it, and the next era's scribe
  judges whether it was fulfilled or broken.
- A live **hybrid meter** counts which model answered, how fast, and how much of the priest's thinking never left
  the device. Go offline and the sky turns to night: the priest keeps talking, the chronicles wait.

No winning or losing. You poke, type, draw and watch the colony's faith grow age after age.

**Play:** https://antheon-yl9go.web.app (desktop Chrome; built for desktop browsers only)

Built for #BuildHybridAI 2026 with Firebase AI Logic hybrid inference.

## What runs where, and why

| Work | Where | Why |
|---|---|---|
| Priest reactions (dozens a minute, one line each, JSON with an action; sigil drawings as images) | **On-device** (`InferenceMode.PREFER_ON_DEVICE`) | Many small calls that must feel instant. Locally they cost nothing, have no quota and work offline. |
| Gospels (every 8 to 12 priest lines, turns them into scripture and a commandment) | **Cloud** (`InferenceMode.ONLY_IN_CLOUD`, gemini-3.5-flash) | The small model speaks in single lines; a stronger model gathers them into something bigger, and its commandment feeds back into the priest. |
| Era chronicle (once every 5 min, reads up to 60 log lines) | **Cloud** (`InferenceMode.ONLY_IN_CLOUD`) | A rare, heavy job: a coherent ~200-word story written from a long log, which a small model does badly. |

Each priest line has a badge that comes from the SDK's reported `inferenceSource`, never guessed:
🧠 on-device, ☁️ cloud, 📜 fallback (canned line).

| Situation | Priest | Gospels and eras |
|---|---|---|
| Nano available, online | on-device | cloud |
| Nano available, offline | on-device | wait ("The scribes await a sign from the heavens"), then run with everything said meanwhile |
| No Nano, online | cloud (badge shows it) | cloud |
| No Nano, offline | canned lines | wait |

The cloud priest is rate-guarded: at most one call every 6 s, 60 s of canned lines after a quota error, and no
priest call while an era is being written. The ants always react to you with reflexes right away; the AI only
decides what the colony does next, so the simulation never waits on a model.

## For judges: try it in two minutes

1. Enable on-device AI (below), open https://antheon-yl9go.web.app and click **Found the colony**.
2. Shake the cursor over the ants, then keep it still. Watch the priest's lines on the right: 🧠 means Gemini Nano
   answered on your machine.
3. Click an ant (the colony mourns), type a word into the Sky Altar, and drag in the sky to draw a sigil.
4. After 8 to 12 priest lines a ☁️ gospel falls from the sky. Click it, or its entry in the log, to read it.
5. Press **E** to end the era now: the cloud scribe writes the chronicle and the ants build a monument.
6. The **hybrid meter** at the top of the log counts every reply by source and speed. Rows still at 0 say when they will move.

## Enable on-device AI in Chrome

1. Desktop Chrome 139 or newer.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and relaunch.
3. Open the game and click **Found the colony**. The chip in the top-right corner shows the model status
   (ready, downloading with a percentage, or unavailable). While it downloads, the priest answers from the cloud.

Without the flag everything still works; the priest just answers from the cloud. Antheon is built for desktop
browsers: phones have no on-device model and the layout isn't made for them.

## Controls

- Move the cursor near the ants: the god draws near. Shake it: the god rages. Keep it still: the god rests.
- Click an ant: it is squished, and the colony mourns.
- Type in the Sky Altar and press Enter: tablets fall.
- Drag in the sky: draw a sigil for the priest to interpret.
- **Sound** is synthesised in the browser; the Sound button mutes it (remembered).
- **Demo controls:** add `?era=60` to the URL for 60-second eras, or press **E** (outside the altar) to end the
  current era right away.
- **Chronicles** lists past ages; gospel entries in the log open their gospel; **New colony** starts over.
  Ages, gospels and the current commandment are saved in this browser.

## Development

Everything runs in Docker (Node isn't needed on the host).

```bash
cp .env.example .env.local   # fill in your Firebase web config + reCAPTCHA Enterprise site key
docker compose up dev        # http://localhost:5173
docker compose run --rm dev npx vitest run
docker compose run --rm dev npm run build
firebase deploy --only hosting
```

Local App Check uses a debug token: register one in the Firebase console (App Check → Manage debug tokens) and put
`VITE_APPCHECK_DEBUG_TOKEN=<token>` in `.env.development.local`, which Vite never loads for a production build.
`npm run build` also fails if the token shows up in `dist/`.

### Layout

- `src/sim/`: the deterministic colony (ant states, reflexes, cursor gestures, altar text sanitising). Pure TypeScript, unit tested.
- `src/ai/`: Firebase setup, prompts, JSON schemas, the priest request queue (coalescing, quota guard), the gospel scheduler and the era scheduler (both with offline queues).
- `src/scenes/`: Phaser drawing of the world, ants, tablets, speech bubbles and the six monuments.
- `src/ui/`: the HTML overlay (HUD, priest log, altar, chronicles).

Stack: Phaser 3, TypeScript, Vite, Vitest, Firebase AI Logic (Gemini Developer API), App Check (reCAPTCHA Enterprise), Firebase Hosting.

## License

MIT
