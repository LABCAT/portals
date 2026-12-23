# Portals No4 — seeded portal rhythm game

Standalone Portals piece (not part of the Intergalactic Portals suite). A portal
piano-roll / rhythm-game view where bass and drums are generated live from a
seed, and the player shapes the loop. Built to evolve the existing lab
ControlPanel and to feed reels through generative seeding.

Route: `/number-4`.

## Engine first — built in the lab

The reusable engine — **Zen Engine** — is built first as a lab package
(`packages/zen-engine`, `@labcat2020/zen-engine`), not inside this series repo.
Portals No4 is its first consumer. Dojo zones will share it later.

Pure, framework-agnostic core: seed, theory, score. Tone.js audio is a separate
entry so the core stays dependency-free and testable in Node. The renderer is not
part of this engine yet.

## Session 1 — Zen Engine library (the coding session)

Build the package in `/var/www/animation-lab`:

1. `src/seed.js` — mulberry32 + `seedToInt`; deterministic, no `Math.random`.
2. `src/theory.js` — C minor scale/chord tables, chord tones, degree -> chord.
3. `src/score.js` — pure `createScore(seed, { bpm, theme })`: engine unit is 2 bars,
   4/4, 16th steps, C minor (test fixture); the No4 score is one generated
   8-bar loop, 90 BPM (double-time drums ≈180; 60/75 options), **drums + bass**.
4. `src/engine.js` — Tone.js playback: MonoSynth bass, MembraneSynth kick,
   NoiseSynth snare; compressor + limiter; `Tone.Part` on the Transport; loop;
   `start` / `stop` / `setBpm` (ramp) / `dispose`.
5. Node tests for seed determinism, theory, score invariants.

No Portal No4 sketch, route, visuals or controls in this session. Lead is the next
engine addition.

## Session 2 — Portals No4 consumer

1. `PortalsNo4.js` sketch + `number-4` metadata, mounted on `/number-4`.
2. Consume `@labcat2020/zen-engine` (link the package; do not publish yet).
3. Portal ring: drums + bass lanes, blocks travel to a hit line, hits flash.
4. Control panel drawer (freestyle): tempo slider, seed display + randomize,
   mute/solo per layer, source (seed/theme), half-time switch, play/pause.
5. `?seed=` makes notes and look reproducible.

Out of scope for the MVP: samples, learning overlay, chords, energy/bounce, offline
reel render, block sequencer.

Locked MVP decisions:

- **One 8-bar loop**, composed from the seed. No 4-bar split.
- **Fully generative:** the seed picks the drum pattern, key, scale and bass line. The
  drums are always double-time drum and bass; sounds are the same for every seed. The MIDI
  theme is a reference only. Tempo 60/75/90 (default 90).
- **Layers:** drums + bass only for now. Lead and chords come later.
- **Drums**: kick, snare, hats.
- **Functional visual only**: ring, lanes, hit flash. No final portal shader look.

## Core model

One seeded `score` object feeds both audio and visuals.

```
score = {
  seed, bpm, bars, beatsPerBar, key: { root, mode },
  progression: [ { degree, chord, startBeat, lengthBeats } ],
  tracks: { bass, kick, snare, hat, lead }
}
note = { track, step, pitch?, velocity, durationSteps, role }
role = root | chordTone | passing | accent
```

- Steps are 16ths. Bars/beats drive layout; seconds are derived.
- Determinism: seeded PRNG only; no runtime `Math.random` in audio or visuals.
- Frame <-> time is a pure function so capture is reproducible.

## Theory engine

- Seed picks root + mode from a safe weighted set (MVP: C minor).
- Progression from functional templates, not random chords.
- Chord tones on strong beats; scale tones as passing on weak beats.
- Bass starts each chord on its root.

## Bass generator

- MVP pattern: bouncy octave/5th, syncopated, staccato.
- Later catalog: pulse, octave, 5th, tresillo, funk, boogie.
- Timbre: MonoSynth square/saw -> fast filter envelope -> light drive.

## Drum generator

- MVP voices: kick, snare, hat.
- MVP groove: DNB two-step/breakbeat — kick, snare on 2/4, 16th hats.
- Later: hat, backbeat/broken/half-time templates, Euclidean rhythms, fills.
- Rules: kick on strong beats, snare on 2/4, no accidental kick+snare clash.

## Audio

- Implemented in `@labcat2020/zen-engine`. Tone.js 15.1.22 (pinned), live
  synthesis only, no audio files.
- Master: compressor + limiter, small reverb send.
- Score -> `Tone.Part` on the Transport with lookahead; loop the bar(s).
- Tempo change ramps over a bar (`Transport.bpm.rampTo`).

## Visual (first version, 2026-12-23)

- You fly down a tunnel. Distance along it is musical time, so each bass note reaches
  the edge of the screen as it plays. Drums are small accents.
- `src/lib/no4Look.js` turns the seed into a look: 6 bass shapes, 6 tunnel shapes,
  4 walls, 3 paths, plus camera and colour. `src/shaders/portalsNo4.frag` draws it.
- `?step=` freezes a point in the loop (0–128). The I key hides the seed details.

## Visual (original brief)

- Circular playfield; bars are sectors; a now-line sweeps; notes are blocks
  travelling to a hit line.
- One lane per track: bass inner/big, drums outer/accent lanes.
- Hit: block flash, ring pulse, particle burst, hue shift.
- Portal shader background keeps the series identity.

## Control panel

- Reuse the lab `ControlPanel` slide-out slot; add `PortalsNo4Controls.astro`.
- MVP freestyle controls: tempo slider (60-180, default 90), seed display +
  randomize, mute/solo per layer, source (seed/theme), half-time switch.
- Play/pause comes from the shared cluster.
- Promote to the shared panel only once proven (shared risk).

## Seeding and reels

- `?seed=N` drives composition and look (structure before hue).
- Seed strip later: prev / next / pin / copy link.
- Shortlist seeds in `docs/reels/` and batch capture one reel per seed.
- Reel audio rendered offline from the same score at capture time.

## Later sessions

- Mute/solo per lane; bars 1/2/4; bounce toggle; energy A/B.
- Seed strip (prev/next/pin/copy).
- Learning overlay: scale degrees, chord tones, roman numerals, "why" card.
- `Tone.Offline` reel render and batch capture.
- Instrument abstraction `synth | sampler`; sample banks from Reason patches.
- No5-12: block sequencer over the same score model.

## MVP acceptance

- `/number-4?seed=X` loads and plays a seeded bass+drum loop.
- Two different seeds give audibly different compositions and looks.
- Tempo slider changes BPM smoothly without restarting the loop.
- Blocks visibly hit the ring in time with the audio.
- Reloading the same `?seed=` reproduces the same audio and visuals.
- No console errors; works on desktop and mobile viewport.

## Open questions

- Exact C-minor progression template list for the MVP.
- First bass/drum pattern definitions and hit-line placement.
- Seed shortlist file format for reels.
