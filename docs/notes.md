# Hybrid check notes (2026-11-27, Chrome 158, macOS, Gemini Nano available)

| Check | Result |
|---|---|
| Priest, `PREFER_ON_DEVICE` | `inferenceSource: on_device`, valid JSON via `promptOptions.responseConstraint`. First call ~10 s (model load), then ~1.9 s. |
| Priest in the cloud (stand-in for "flag off": same schema, `ONLY_IN_CLOUD`) | `in_cloud`, valid JSON via `responseJsonSchema`, ~1.3 s. |
| Era, `ONLY_IN_CLOUD` (`gemini-3.5-flash-lite`) | Valid `EraResult` (title, ~140-word chronicle, unlock `sugar_temple`), ~2.5 s. |
| App Check | Debug provider with a registered token (`VITE_APPCHECK_DEBUG_TOKEN` in `.env.local`) accepted. |
| Offline priest | Not checked yet (the Chrome extension cannot toggle DevTools offline); check by hand before the video. |

SDK facts found in `@firebase/ai` 13.4.0 typings:
- `InferenceSource` values are lowercase: `on_device` / `in_cloud`.
- On-device ignores `generationConfig`; the JSON schema must also go in `onDeviceParams.promptOptions.responseConstraint`.
- Default on-device `expectedInputs` includes image; we pass text-only (`en`) create options.
- Default hybrid cloud model: `gemini-3.5-flash-lite`.

Prompt tuning: without a meanings line, both models answered a squish with `worship`; with it, squish → `mourn`, shake → `flee`.
