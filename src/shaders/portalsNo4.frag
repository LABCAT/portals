// #PortalsNo4 — a flight down a tunnel built from the seed's bassline.
//
// Distance along the tunnel is musical time: a bass note that sounds in N 16th
// steps is N steps ahead, and reaches the edge of the screen (zHit) exactly as
// it plays. uForm picks what a note looks like. Drums are only accents.
//
// No raymarching: from the axis, a ray meets a wall at focal / (distance to
// that wall on screen). Everything is a function of uStep, so a frame can be
// reproduced from the seed and the step.
precision highp float;

#define TAU 6.28318530718
#define NOTES 16

uniform vec2 uRes;
uniform float uStep;        // position in the loop, 16th steps
uniform float uSteps;       // loop length, steps
uniform float uFade;

uniform vec4 uNotes[NOTES]; // steps until it plays, length, pitch class, velocity
uniform float uBass;        // 0..1 envelope of the sounding bass note
uniform float uBassAge;     // steps since it started
uniform float uBassPitch;   // its pitch class
uniform float uKick;
uniform float uSnare;
uniform float uHat;
uniform float uHatSeed;

uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;

uniform float uSides;
uniform float uBend;
uniform float uBendFreq;
uniform float uTwist;
uniform float uFold;
uniform float uWall;
uniform float uWallGlow;
uniform float uRib;
uniform float uCells;
uniform float uForm;
uniform float uGateSides;
uniform float uStar;
uniform float uSpread;
uniform float uGateTurn;
uniform float uFocal;
uniform float uSpeed;
uniform float uSpin;
uniform float uAim;
uniform float uCore;
uniform float uFog;

float zHit;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

// Fold a point into one wedge of n; returns the wedge number in z.
vec3 wedge(vec2 p, float n) {
  float seg = TAU / n;
  float a = atan(p.y, p.x) + seg * 0.5;
  float id = floor(a / seg);
  a = a - id * seg - seg * 0.5;
  return vec3(length(p) * vec2(cos(a), sin(a)), mod(id, n));
}

// Distance from the axis, measured to the nearest wall. sides 0 is round.
float across(vec2 p, float sides) {
  return sides < 2.5 ? length(p) : wedge(p, sides).x;
}

vec3 pitchColour(float pitch) {
  float t = fract(pitch / 12.0) * 3.0;
  vec3 ab = mix(uColA, uColB, smoothstep(0.0, 1.0, t));
  vec3 bc = mix(uColB, uColC, smoothstep(1.0, 2.0, t));
  vec3 ca = mix(uColC, uColA, smoothstep(2.0, 3.0, t));
  return t < 1.0 ? ab : (t < 2.0 ? bc : ca);
}

// Sideways drift of the tunnel at depth z. Turns a whole number of times a loop.
vec2 pathAt(float z) {
  float here = uStep / uSteps * TAU * 2.0;
  float there = here + z * uBendFreq;
  return uBend * vec2(sin(there) - sin(here), cos(there) - cos(here));
}

// Screen point → position in the tunnel's cross-section at depth z.
vec2 atDepth(vec2 p, float z) {
  return rot(uTwist * (z - zHit)) * (p * z / uFocal - pathAt(z));
}

float fog(float z) { return exp(-z * uFog); }

void main() {
  vec2 p = (2.0 * gl_FragCoord.xy - uRes) / min(uRes.x, uRes.y);
  float px = 2.0 / min(uRes.x, uRes.y);
  zHit = uFocal;

  // Camera: slow roll, drifting aim, a small push on the kick and bass.
  float turn = uStep / uSteps * TAU;
  p *= 1.0 - 0.035 * uKick - 0.03 * uBass;
  p += uAim * vec2(sin(turn), cos(turn * 2.0));
  p = rot(uSpin * turn) * p;
  if (uFold > 1.5) {
    p = wedge(p, uFold * 2.0).xy;
    p.y = abs(p.y);
  }

  // Where this pixel meets the wall. A few passes settle the bend and twist.
  float z = uFocal / max(across(p, uSides), 0.015);
  for (int i = 0; i < 4; i++) {
    vec2 q = atDepth(p, z) * uFocal / z;
    z = mix(z, uFocal / max(across(q, uSides), 0.015), 0.75);
  }
  z = min(z, 70.0);
  vec2 q = atDepth(p, z);
  float sides = uSides < 2.5 ? 12.0 : uSides;
  vec3 face = wedge(q, sides);
  float halfFace = tan(TAU / sides * 0.5);
  float u = face.y / (max(face.x, 1e-3) * halfFace); // -1..1 across one wall
  float lane = face.z;

  float ahead = (z - zHit) / uSpeed;                 // steps until this wall arrives
  float at = uStep + ahead;                          // its place in the loop
  float blur = z * z / uFocal * px / uSpeed;         // steps covered by one pixel
  float dim = fog(z);

  vec3 sounding = pitchColour(uBassPitch);
  vec3 base = mix(uColA, uColC, 0.5 + 0.5 * sin(at / uSteps * TAU * 4.0));

  // --- Wall -------------------------------------------------------------
  float seam = smoothstep(0.86 - blur * 0.1, 1.0, abs(u));
  float ribAt = abs(fract(at / uRib + 0.5) - 0.5) * uRib;
  float rib = smoothstep(0.07 + blur, 0.0, ribAt) / (1.0 + blur * 3.0);
  float cellU = floor((u * 0.5 + 0.5) * uCells);
  float cellZ = mod(floor(at / uRib), uSteps / uRib);
  float cell = hash(vec2(cellU + lane * 17.0, cellZ));

  float wall;
  if (uWall < 0.5) {
    wall = seam * 1.5 + rib * 1.3;
  } else if (uWall < 1.5) {
    float edge = smoothstep(1.0, 0.8, abs(fract((u * 0.5 + 0.5) * uCells) * 2.0 - 1.0));
    wall = cell * cell * 0.9 * edge * smoothstep(0.0, 0.12 + blur, ribAt) + seam * 0.2;
  } else if (uWall < 2.5) {
    float strand = hash(vec2(floor((u * 0.5 + 0.5) * uCells * 5.0) + lane * 31.0, floor(mod(at, uSteps) / 8.0)));
    float along = fract(at / 8.0 + strand);
    wall = step(0.62, strand) * smoothstep(0.0, 0.08, along) * smoothstep(0.75, 0.1, along) * 1.3;
  } else {
    float arrow = abs(fract((at - abs(u) * 1.6) / max(uRib, 2.0)) - 0.5) * 2.0;
    wall = smoothstep(0.55 - blur * 0.2, 0.75 + blur * 0.2, arrow) * 0.7 + seam * 0.35;
  }
  vec3 col = base * wall * wall * uWallGlow * 0.45 * dim;

  // The sounding note lights the walls: a wave of its colour runs ahead.
  float wave = ahead - uBassAge * 3.5;
  col += sounding * (0.03 + wall) * exp(-wave * wave * 0.12) * exp(-uBassAge * 0.35) * 0.6 * dim;
  col += sounding * wall * uBass * 0.12 * dim;

  // Drums: the snare lights the ribs, hats spark single cells.
  col += vec3(1.0) * (seam + rib) * uSnare * 0.22 * dim;
  col += vec3(1.0) * step(0.965, hash(vec2(cell * 91.0, uHatSeed))) * uHat * 0.35 * dim;

  // --- Bass notes -------------------------------------------------------
  for (int i = 0; i < NOTES; i++) {
    vec4 note = uNotes[i];
    if (note.w <= 0.0) continue;
    vec3 tint = pitchColour(note.z) * note.w;
    float zn = zHit + note.x * uSpeed;
    float past = note.x < 0.0 ? exp(note.x * 0.9) : 1.0;
    // Notes brighten as they arrive.
    float near = (0.45 + 1.1 * exp(-abs(note.x) * 0.35)) * past;

    if (uForm < 1.5 || uForm > 4.5) {
      // Free-standing shapes that fly past the camera.
      if (zn < 0.06 || zn > z + 0.4) continue;
      vec2 g = rot(uGateTurn * note.z) * atDepth(p, zn);
      float soft = zn / uFocal * px;
      if (uForm < 1.5) {
        float r = across(g, uGateSides);
        if (uStar > 0.0) r *= 1.0 + uStar * cos(atan(g.y, g.x) * max(uGateSides, 5.0));
        float d = r - 0.8;
        float line = smoothstep(0.045 + soft, 0.012, abs(d));
        float halo = exp(-abs(d) * 14.0) * 0.3;
        col += (mix(tint, vec3(1.0), 0.45 * line) * line * 1.5 + tint * halo) * near * fog(zn);
        if (uForm > 0.5) col = mix(col, col * 0.75 + tint * 0.3, step(d, 0.0) * 0.45 * near * fog(zn));
      } else {
        vec2 o = wedge(rot(note.z * 0.5236) * g, uSpread).xy - vec2(0.56, 0.0);
        float d = length(o);
        float ball = smoothstep(0.13 + soft, 0.1, d);
        col += (mix(tint, vec3(1.0), 0.6 * smoothstep(0.12, 0.0, d)) * ball * 1.4
              + tint * 0.01 / (d * d + 0.03)) * near * fog(zn);
      }
    } else {
      // Notes laid along the wall, as long as they sound.
      float inside = smoothstep(-blur, blur + 0.02, ahead - note.x)
                   * smoothstep(-blur, blur + 0.02, note.x + max(note.y, 0.6) - ahead);
      if (inside <= 0.0) continue;
      float where;
      if (uForm < 2.5) {
        float target = mod(note.z, sides);
        float mirror = mod(note.z + floor(sides * 0.5), sides);
        where = (lane == target || lane == mirror ? 1.0 : 0.0) * smoothstep(1.0, 0.86, abs(u));
        where *= 0.65 + 0.6 * smoothstep(0.55, 0.85, abs(u));
      } else if (uForm < 3.5) {
        vec2 r = wedge(rot(note.z * 0.5236 + at * 0.0981748) * q, uSpread).xy;
        float off = abs(atan(r.y, r.x)) * uSpread;
        where = smoothstep(0.75, 0.45, off) + 0.35 * exp(-off * 1.6);
      } else {
        where = 0.12 + 0.88 * smoothstep(0.35, 1.0, abs(u));
      }
      col += mix(tint, vec3(1.0), 0.2 * exp(-abs(note.x) * 0.5)) * inside * where * near * dim * 0.9;
    }
  }

  // --- Far light --------------------------------------------------------
  vec2 far = p - pathAt(34.0) * uFocal / 34.0;
  float core = across(rot(uTwist * 34.0) * far, uSides);
  col += mix(uColB, sounding, 0.6) * uCore * (0.55 + 0.9 * uBass) * exp(-core * 13.0);
  col += vec3(1.0) * uCore * (0.35 + 0.5 * uKick) * exp(-core * 26.0);

  col *= 1.0 + 0.12 * uKick;
  col = 1.0 - exp(-max(col - 0.012, 0.0) * 1.6);
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)) * uFade, 1.0);
}
