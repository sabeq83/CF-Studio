---
name: remotion-best-practices
description: Official Remotion v4 best practices for deterministic React video compositions in CF Studio (timing, springs, fonts, captions, paths, media-utils, safe zones, and headless rendering).
---

# Remotion Best Practices (CF Studio Standard)

1. **Frame-Driven Determinism Only**
   - Every visual change, motion, opacity, transform, counter, particle position, or chart height MUST be derived from `useCurrentFrame()` and `useVideoConfig()` (`fps`, `width`, `height`, `durationInFrames`).
   - NEVER use `Math.random()`, `Date.now()`, `setTimeout`, `setInterval`, `requestAnimationFrame`, CSS `transition`, or CSS `@keyframes` inside `remotion/` components. For pseudo-random placement (particles, grain, staggered timings), use deterministic seeded formulas from element indices.

2. **Springs & Clamped Interpolation**
   - Avoid stiff linear motion for UI entrances; prefer `spring({ frame, fps, config: { damping, stiffness, mass } })`.
   - Always clamp `interpolate()` with `{ extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }` whenever values should not overshoot outside `[inputRange[0], inputRange[last]]`.
   - Account for `<Sequence from={...}>`: inside a `<Sequence>`, `useCurrentFrame()` starts at `0` relative to that sequence.

3. **Typography & Font Loading Guardrail (`@remotion/google-fonts`)**
   - Load font packages once at module scope (`loadFont('normal', { weights: [...], subsets: ['latin'] })`) and preserve `waitUntilDone()` handling so frame `0` never falls back to system Arial or Times New Roman.
   - Always specify font families explicitly (`HEADING_FONT_FAMILY` / `BODY_FONT_FAMILY`) on root containers, pills, and cards.

4. **Video, Image & Audio Loading**
   - Prefer `<OffthreadVideo>` for background/MP4 clips inside `renderMedia()` so frames decode deterministically during headless Chrome capture.
   - Always mute `<OffthreadVideo muted />` when voice-over (`<Audio>`) drives the scene unless audio mixing is explicitly desired.
   - For audio playback and SFX, keep local files under `public/assets/...` or `public/uploads/...` so `rewriteLocalPublicUrls()` in `lib/remotion-engine.js` serves them over HTTP range requests during render.
   - Guard `useAudioData(audioUrl)` cleanly: return `null` while `audioData` is unresolved or absent rather than assuming non-null metadata.

5. **Vector Graphics & Path Evolution (`@remotion/paths` + `lucide-react`)**
   - Use crisp SVG vectors (`lucide-react`) instead of emoji/bitmap icons for 1080p vertical video.
   - Animate connector lines, underline highlights, and checkmark confirmations with `evolvePath(progress, pathD)` (`strokeDasharray` + `strokeDashoffset`).

6. **Word-Level Captions (`@remotion/captions`)**
   - Format word timestamps using official `Caption` objects (`{ text, startMs, endMs, timestampMs, confidence }`) and group pages cleanly with `createTikTokStyleCaptions()` so active tokens stay readable and centered inside safe zones.

7. **Modular Composition Contracts (CF Studio)**
   - Keep `calculateMetadata` aligned with `9:16` (`1080x1920`) and `4:5` (`1080x1350`) at `30fps`.
   - Keep `ExplainerModularV1`, `HybridClipOverlayV1`, `ProductQuickSpecV1`, and legacy `GarliBeeExplainer` 100% backward-compatible with optional props having clean defaults.
