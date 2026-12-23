import p5 from 'p5';
import '../lib/p5.fps.js';
import * as Tone from 'tone';
import { createGenerativeScore, createThemeScore, portalsNo4 } from '@labcat2020/zen-engine';
import { createEngine } from '@labcat2020/zen-engine/engine';
import vert from '../shaders/portalLoop.vert?raw';
import frag from '../shaders/portalsNo4.frag?raw';
import { createNo4Look } from '../lib/no4Look.js';

const DEFAULT_BPM = 90;
const MIN_BPM = 60;
const MAX_BPM = 180;
const TRACKS = ['bass', 'kick', 'snare', 'hat'];
// 'seed' composes a new loop from the seed; 'theme' plays the written MIDI for reference.
const SOURCES = ['seed', 'theme'];
const MAX_NOTES = 16; // matches NOTES in portalsNo4.frag
const STEPS_PER_SECTION = 32; // colours move on every 2 bars
const SEED_FADE_MS = 500;

const clampBpm = (v) => Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(Number(v) || DEFAULT_BPM)));

const readParams = () => {
  const q = new URLSearchParams(window.location.search);
  const seedRaw = q.get('seed');
  const seed = seedRaw === null || seedRaw === '' ? String(Math.floor(Math.random() * 100000)) : seedRaw;
  const source = SOURCES.includes(q.get('source')) ? q.get('source') : 'seed';
  return { seed, bpm: clampBpm(q.get('bpm') ?? DEFAULT_BPM), source };
};

const writeParams = (state) => {
  const q = new URLSearchParams(window.location.search);
  q.set('seed', state.seed);
  q.set('bpm', String(state.bpm));
  if (state.source === 'theme') q.set('source', 'theme');
  else q.delete('source');
  window.history.replaceState(null, '', `${window.location.pathname}?${q}`);
};

const buildScore = (seed, source, bpm) =>
  source === 'theme' ? createThemeScore(portalsNo4, { bpm }) : createGenerativeScore(seed, { bpm });

// What the seed picked, so a good (or bad) result can be described.
const describe = ({ recipe, key }) => recipe ? [
  `drums: ${recipe.beat} beat, ${recipe.hats} hats, ${recipe.fill} fill`,
  `bass: ${recipe.bassRhythm} rhythm, ${recipe.bassContour} line`,
  `key: ${key.root} ${key.mode}, roots: ${recipe.movement}`,
] : ['written theme (reference)'];

const describeLook = ({ recipe }) =>
  `look: ${recipe.bassForm} in a ${recipe.path} ${recipe.tunnel} tunnel, ${recipe.wall} walls, ${recipe.lens} lens`
  + `${recipe.twist ? ', twisted' : ''}${recipe.fold ? `, mirrored x${recipe.fold}` : ''}, ${recipe.harmony} colours`;

/** The latest note at or before `step`, and how many steps ago it started. */
const latest = (notes, step, total) => {
  let found = null;
  for (const note of notes) if (note.step <= step) found = note;
  if (found) return { note: found, age: step - found.step };
  const last = notes.at(-1);
  return last ? { note: last, age: step + total - last.step } : { note: null, age: Infinity };
};

const sketch = (p) => {
  const params = readParams();
  const state = {
    seed: params.seed,
    bpm: params.bpm,
    source: params.source,
    playing: false,
    muted: { bass: false, kick: false, snare: false, hat: false },
    solo: { bass: false, kick: false, snare: false, hat: false },
  };

  let score = buildScore(state.seed, state.source, state.bpm);
  let engine = null;
  let look = createNo4Look(state.seed);
  let shader = null;
  let info = null;
  let seedChangedAt = -Infinity;
  let hasPlayed = false;
  let started = false;

  const emitState = () => {
    window.dispatchEvent(new CustomEvent('portals4:state', {
      detail: { seed: state.seed, bpm: state.bpm, source: state.source, muted: { ...state.muted }, solo: { ...state.solo } },
    }));
  };

  const audible = (track) => {
    const anySolo = TRACKS.some((t) => state.solo[t]);
    if (anySolo) return !!state.solo[track];
    return !state.muted[track];
  };

  const applyMix = () => {
    if (!engine) return;
    for (const track of TRACKS) engine.setMuted(track, !audible(track));
  };

  const disposePlayback = () => {
    if (engine) { engine.dispose(); engine = null; }
  };

  // Swap in the current score at the same place in the loop.
  const rebuildPlayback = () => {
    const transport = Tone.getTransport();
    const wasPlaying = transport.state === 'started';
    const ticks = Math.round(transport.ticks);
    disposePlayback();
    engine = createEngine(score, { bpm: state.bpm });
    applyMix();
    if (wasPlaying) transport.start(undefined, `${ticks}i`);
    else transport.ticks = ticks;
  };

  const ensureAudio = async () => {
    await Tone.start();
    if (!engine) {
      rebuildPlayback();
    }
  };

  const play = async () => {
    await ensureAudio();
    if (Tone.getTransport().state !== 'started') {
      Tone.getTransport().start();
    }
    state.playing = true;
    hasPlayed = true;
    emitPlayback(true);
  };

  const pause = () => {
    if (Tone.getTransport().state === 'started') Tone.getTransport().pause();
    state.playing = false;
    emitPlayback(false);
  };

  const toggle = async () => {
    if (state.playing) pause();
    else await play();
  };

  const emitPlayback = (playing) => {
    window.dispatchEvent(new CustomEvent('labcat:playback', { detail: { playing } }));
  };

  const setTempo = (bpm) => {
    state.bpm = clampBpm(bpm);
    Tone.getTransport().bpm.rampTo(state.bpm, 0.08);
    if (score) score.bpm = state.bpm;
    writeParams(state);
    emitState();
  };

  const applySeed = (nextSeed) => {
    state.seed = String(nextSeed);
    score = buildScore(state.seed, state.source, state.bpm);
    look = createNo4Look(state.seed);
    seedChangedAt = p.millis();
    if (engine) rebuildPlayback();
    showInfo();
    writeParams(state);
    emitState();
  };

  const setSource = (source) => {
    state.source = SOURCES.includes(source) ? source : 'seed';
    applySeed(state.seed);
  };

  // A new seed always means a new composition, so leave the reference theme.
  const randomizeSeed = () => {
    state.source = 'seed';
    applySeed(Math.floor(Math.random() * 100000));
  };

  const toggleMute = (track) => {
    if (!TRACKS.includes(track)) return;
    state.muted[track] = !state.muted[track];
    applyMix();
    emitState();
  };

  const toggleSolo = (track) => {
    if (!TRACKS.includes(track)) return;
    state.solo[track] = !state.solo[track];
    applyMix();
    emitState();
  };

  const showInfo = () => {
    if (info) info.textContent = [`seed ${state.seed}  (press I to hide)`, ...describe(score), describeLook(look)].join('\n');
  };

  const freezeStep = new URLSearchParams(window.location.search).get('step');

  // Position in the loop, in 16th steps. Read from the transport's ticks so tempo
  // changes stay in sync, at the time now sounding: transport.ticks runs ahead by
  // Tone's scheduling lookahead. Before the first play the tunnel flies silently.
  const currentStep = () => {
    if (freezeStep !== null) return Number(freezeStep) % score.steps;
    if (!hasPlayed) return ((p.millis() / 60000) * state.bpm * score.stepsPerBeat) % score.steps;
    const transport = Tone.getTransport();
    const ticks = Math.max(0, transport.getTicksAtTime(Tone.immediate()));
    return ((ticks / transport.PPQ) * score.stepsPerBeat) % score.steps;
  };

  /** The bass notes just passed and coming up, as the shader's uNotes. */
  const upcomingNotes = (step) => {
    const total = score.steps;
    const out = new Array(MAX_NOTES * 4).fill(0);
    if (!audible('bass')) return out;
    score.tracks.bass
      .flatMap((note) => [-total, 0, total].map((shift) => ({ note, away: note.step + shift - step })))
      .filter(({ note, away }) => away + note.durationSteps > -2)
      .sort((a, b) => a.away - b.away)
      .slice(0, MAX_NOTES)
      .forEach(({ note, away }, i) => {
        out.splice(i * 4, 4, away, note.durationSteps, note.pitch % 12, note.velocity);
      });
    return out;
  };

  const hit = (track, step, decay) => {
    if (!audible(track)) return 0;
    const { note, age } = latest(score.tracks[track], step, score.steps);
    return note ? note.velocity * Math.exp(-age * decay) : 0;
  };

  const onToggle = () => { toggle().catch(console.error); };
  const onTempo = (e) => setTempo(e.detail?.bpm);
  const onSeedRandom = () => randomizeSeed();
  const onMute = (e) => toggleMute(e.detail?.track);
  const onSolo = (e) => toggleSolo(e.detail?.track);
  const onSource = (e) => setSource(e.detail?.source);

  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.key.toLowerCase() !== 'i') return;
    info.style.display = info.style.display === 'none' ? '' : 'none';
  };

  p.setup = () => {
    p.createCanvas(window.innerWidth, window.innerHeight, p.WEBGL);
    p.pixelDensity(Number(new URLSearchParams(window.location.search).get('pd')) || 1);
    p.noStroke();
    shader = p.createShader(vert, frag);
    info = document.createElement('div');
    info.style.cssText =
      'position:fixed;left:12px;top:12px;z-index:10;font:12px/1.5 monospace;color:#fff;opacity:.7;white-space:pre-line;pointer-events:none;text-shadow:0 0 4px #000';
    document.body.appendChild(info);
    showInfo();
    window.addEventListener('keydown', onKey);
    if (new URLSearchParams(window.location.search).get('fps') !== '0') p.enableFpsIndicator();
    window.toggleFps = () => p.toggleFpsIndicator();
    window.addEventListener('labcat:toggle-playback', onToggle);
    window.addEventListener('portals4:tempo', onTempo);
    window.addEventListener('portals4:seed-random', onSeedRandom);
    window.addEventListener('portals4:mute', onMute);
    window.addEventListener('portals4:solo', onSolo);
    window.addEventListener('portals4:source', onSource);

    writeParams(state);
    emitState();
    emitPlayback(false);
  };

  // Start audio context on first gesture; shared play button controls transport.
  const gestureStart = async (e) => {
    const target = e?.target;
    if (target && typeof target.closest === 'function' && target.closest('[data-control-panel]')) return;
    if (started) return;
    started = true;
    try {
      await ensureAudio();
      if (Tone.getTransport().state !== 'started') {
        await play();
      }
    } catch (err) {
      console.error('[PortalsNo4] audio start failed', err);
      started = false;
    }
  };
  window.addEventListener('pointerdown', gestureStart, { once: false });

  // Drop the resolution when the GPU can't keep up, as the Portals suite does.
  let slowMs = 0;
  let slowFrames = 0;
  const adaptResolution = () => {
    if (freezeStep !== null) return;
    slowMs += p.deltaTime;
    if (++slowFrames < 30) return;
    const average = slowMs / slowFrames;
    slowMs = 0;
    slowFrames = 0;
    const density = p.pixelDensity();
    if (average > 21 && density > 0.35) p.pixelDensity(Math.max(0.35, density * 0.8));
  };

  p.draw = () => {
    adaptResolution();
    const step = currentStep();
    const total = score.steps;
    const bass = latest(score.tracks.bass, step, total);
    const bassOn = bass.note && audible('bass');
    const held = bassOn && bass.age < bass.note.durationSteps ? 0.45 : 0;

    p.shader(shader);
    shader.setUniform('uRes', [p.width * p.pixelDensity(), p.height * p.pixelDensity()]);
    shader.setUniform('uStep', step);
    shader.setUniform('uSteps', total);
    shader.setUniform('uFade', Math.min(1, 0.12 + (0.88 * (p.millis() - seedChangedAt)) / SEED_FADE_MS));
    for (const [name, value] of Object.entries(look.uniforms)) shader.setUniform(name, value);

    // Every 2 bars the three colours swap roles, easing over half a beat.
    const section = Math.floor(step / STEPS_PER_SECTION);
    const ease = Math.min(1, (step - section * STEPS_PER_SECTION) / 2);
    ['uColA', 'uColB', 'uColC'].forEach((name, i) => {
      const to = look.colours[(i + section) % 3];
      const from = look.colours[(i + section + 2) % 3];
      shader.setUniform(name, to.map((v, k) => from[k] + (v - from[k]) * ease));
    });

    shader.setUniform('uNotes', upcomingNotes(step));
    shader.setUniform('uBass', bassOn ? Math.max(held, Math.exp(-bass.age * 0.6)) * bass.note.velocity : 0);
    shader.setUniform('uBassAge', bassOn ? bass.age : 99);
    shader.setUniform('uBassPitch', bass.note ? bass.note.pitch % 12 : 0);
    shader.setUniform('uKick', hit('kick', step, 0.9));
    shader.setUniform('uSnare', hit('snare', step, 1.1));
    shader.setUniform('uHat', hit('hat', step, 2.2));
    shader.setUniform('uHatSeed', Math.floor(step * 2));
    p.plane(p.width, p.height);
  };

  p.windowResized = () => p.resizeCanvas(window.innerWidth, window.innerHeight);

  p.remove = (() => {
    const orig = p.remove.bind(p);
    return () => {
      window.removeEventListener('labcat:toggle-playback', onToggle);
      window.removeEventListener('portals4:tempo', onTempo);
      window.removeEventListener('portals4:seed-random', onSeedRandom);
      window.removeEventListener('portals4:mute', onMute);
      window.removeEventListener('portals4:solo', onSolo);
      window.removeEventListener('portals4:source', onSource);
      window.removeEventListener('pointerdown', gestureStart);
      window.removeEventListener('keydown', onKey);
      info?.remove();
      disposePlayback();
      orig();
    };
  })();
};

new p5(sketch);
