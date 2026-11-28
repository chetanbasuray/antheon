# Devpost draft: Antheon

**Tagline:** An ant farm that worships your cursor. A local AI priest reacts to every move; the cloud turns its words into gospels and history.

## Inspiration

Ant farms are hypnotic, but the ants don't care about you. I wondered what would happen if they did, and
got it slightly wrong: tiny ants that take your mouse cursor for a god and every word you type for scripture.
It also turned out to be a natural fit for hybrid AI. A god who gets a reply only every few seconds isn't
much of a god, but a whole era of history needs a bigger mind than a small local model.

## What it does

About 50 ants live in a cross-section of soil. Your cursor is the sky-god: come close and they gather to
worship, shake it and they flee, rest it and they pray, click one and the colony mourns. Type into the Sky
Altar and your words fall as stone tablets that the ants crowd around.

The **High Priest**, running on-device with Gemini Nano in Chrome, answers every event with one line and
an action (worship, flee, build a shrine, declare heresy, mourn, celebrate) that the simulation actually
carries out. Every 8 to 12 of those lines go up to the cloud, and a stronger Gemini model turns them into a
**gospel**: a title, a short scripture and a commandment. It falls from the sky as a banner, and from then on the
priest follows the commandment, so the cloud shapes what the local model says next. Every five minutes the **cloud scribe** (Gemini) reads the era's log and writes its chronicle,
names the new age, and unlocks one of six monuments: a sugar temple, a crumb pyramid, a tunnel cathedral,
a cursor idol... The ants spend the next 30 seconds building it on the surface. Ages, chronicles and
monuments are saved in the browser.

Drag in the sky and you draw a glowing **sigil**. The priest is shown a picture of it, on-device, and reads
the omen: a star, a heart, a spiral each mean something different to ants. Every chronicle ends with a
**prophecy**; the priest hears it, and the next era's scribe rules on whether it came true. A **hybrid meter**
shows live how many replies came from the device, the cloud or canned lines, their average latency, and what
share of the priest's words never left your machine. Unplug the network and the sky turns to night: the
priest keeps speaking, and the chronicles wait for the heavens to return.

## How we built it

- **Phaser 3 + TypeScript + Vite** for the world, the ants (a small state machine with steering), particles and tweens. All art is drawn in code.
- **Firebase AI Logic** with two model instances:
  - Priest: `InferenceMode.PREFER_ON_DEVICE` with a JSON schema (`responseConstraint` on-device, `responseJsonSchema` in the cloud), so both paths return the same shape. Sigils go in as `inlineData` PNG parts, which the SDK hands to Gemini Nano as image input.
  - Gospels: `InferenceMode.ONLY_IN_CLOUD` (gemini-3.5-flash). A scheduler batches 8 to 12 priest lines; offline or after a failed call, lines keep piling up and go up together once it works.
  - Scribe: `InferenceMode.ONLY_IN_CLOUD` with its own schema; the monument is picked from a fixed enum so the game can always draw it.
- **App Check** with reCAPTCHA Enterprise (debug token locally), **Firebase Hosting**.
- Synthesised Web Audio sound (no audio files), with a remembered mute.
- Vitest unit tests (89) for the gesture detector, the coalescing priest queue and quota guard, the gospel and era schedulers and their offline queues, the HUD, reply validation, the colony simulation and save files.

## Why hybrid

The priest makes dozens of tiny calls a minute and has to feel instant, so it runs locally: free, no quota,
works offline. Gospels and chronicles are rare, heavier jobs that read many lines and need a stronger model, so
they go to the cloud: roughly one cloud call for every ten local ones. The gospel's commandment flows back into
the local priest's prompt, so the two models work as one loop rather than side by side. Each priest line shows a badge from the SDK's reported `inferenceSource` (🧠 on-device / ☁️ cloud /
📜 fallback), so you can see the split live. Without Nano the priest falls back to the cloud with a rate guard
(one call per 6 s, a 60 s cool-down on quota errors). Offline, the priest keeps talking and the eras wait
until the connection comes back.

## Challenges

- On-device inference ignores `generationConfig`, so structured output needs the schema passed separately in `onDeviceParams.promptOptions.responseConstraint`.
- Small models took every event as worship, even crushing an ant. One line explaining what each event means to the colony fixed it: squishes now bring mourning, shakes bring flight.
- Never letting the simulation wait on a model: ants react with instant reflexes, events that arrive while the priest is busy are merged ("3 shakes, 1 tablet"), and the AI reply sets the colony's mood a moment later.

## What's next

More monuments that can vary, ants that remember heresies across ages, and a mobile version once on-device models reach mobile browsers.

## Try it

- Live: https://antheon-yl9go.web.app (desktop Chrome only; enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` for on-device)
- Code: https://github.com/chetanbasuray/antheon
- Demo controls: `?era=60` for one-minute eras, **E** to end an era now.
