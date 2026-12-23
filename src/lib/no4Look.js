// Seed → look for PortalsNo4. Pure: seed in, plain values out. Every value in
// `uniforms` goes straight to portalsNo4.frag. Structure comes first (tunnel
// shape, wall, what a bass note looks like, bend), colour last. Each group has
// its own stream, so adding an option to one leaves the others alone.
import { createRng } from '@labcat2020/zen-engine/seed';

const TUNNELS = { triangle: 3, square: 4, pentagon: 5, hexagon: 6, octagon: 8, round: 0 };
export const WALLS = ['neon', 'tiles', 'streaks', 'chevrons'];
export const BASS_FORMS = ['gates', 'films', 'panels', 'ribbon', 'bands', 'orbs'];
const HARMONIES = {
  duo: [0, 0.5, 0.04],
  triad: [0, 0.333, 0.667],
  split: [0, 0.42, 0.58],
  close: [0, 0.09, 0.18],
  clash: [0, 0.25, 0.5],
};

const hueToLinear = (h, s, v) => {
  const channel = (n) => {
    const k = (n + (((h % 1) + 1) % 1) * 6) % 6;
    return Math.pow(v - v * s * Math.max(0, Math.min(k, 4 - k, 1)), 2.2);
  };
  return [channel(5), channel(3), channel(1)];
};

export const createNo4Look = (seed) => {
  const stream = (group) => {
    const rng = createRng(`no4-look:${group}:${seed}`);
    return {
      pick: (list) => list[Math.floor(rng() * list.length)],
      range: (min, max) => min + rng() * (max - min),
    };
  };

  const shape = stream('shape');
  const tunnel = shape.pick(Object.keys(TUNNELS));
  const path = shape.pick(['straight', 'straight', 'curved', 'winding']);
  const twist = shape.pick([-0.07, 0, 0, 0.07]);
  // A mirror fold only shows when the tunnel leaves the centre.
  const fold = path === 'straight' ? 0 : shape.pick([0, 0, 2, 3, 4]);

  const wallStream = stream('wall');
  const wall = wallStream.pick(WALLS);
  const bassStream = stream('bass');
  const bassForm = bassStream.pick(BASS_FORMS);

  const camera = stream('camera');
  const lens = camera.pick(['wide', 'normal', 'long']);

  const colour = stream('colour');
  const harmony = colour.pick(Object.keys(HARMONIES));
  const hue = colour.range(0, 1);
  const saturation = colour.pick([0.72, 0.9, 0.97]);
  const [a, b, c] = HARMONIES[harmony].map((shift) => hueToLinear(hue + shift, saturation, 1));

  return {
    recipe: { tunnel, path, wall, bassForm, lens, harmony, fold, twist: twist !== 0 },
    colours: [a, b, c],
    uniforms: {
      uSides: TUNNELS[tunnel],
      uBend: { straight: 0, curved: 0.5, winding: 0.6 }[path],
      uBendFreq: { straight: 0, curved: 0.09, winding: 0.14 }[path],
      uTwist: twist,
      uFold: fold,
      uWall: WALLS.indexOf(wall),
      uWallGlow: wallStream.pick([0.35, 0.6, 0.9]),
      uRib: wallStream.pick([1, 2, 4]),
      uCells: wallStream.pick([2, 4, 6]),
      uForm: BASS_FORMS.indexOf(bassForm),
      // Gates can match the tunnel or cut across it.
      uGateSides: bassStream.pick([TUNNELS[tunnel], 3, 4, 6, 0]),
      uStar: bassStream.pick([0, 0, 0.28]),
      uSpread: bassStream.pick([2, 3, 4, 6]),
      uGateTurn: bassStream.pick([0, 0, 0.26, 0.52]),
      uFocal: { wide: 0.75, normal: 1.15, long: 1.7 }[lens],
      uSpeed: camera.pick([0.9, 1.3, 1.8]),
      // Whole turns per 8-bar loop, so the loop is seamless.
      uSpin: camera.pick([-2, -1, 0, 0, 1, 2]),
      uAim: camera.pick([0, 0, 0.18]),
      uCore: camera.pick([0.35, 0.8, 1.4]),
      uFog: camera.pick([0.05, 0.085, 0.13]),
    },
  };
};
