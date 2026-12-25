// Original score for 《浮屿夜歌》, played by the step sequencer in engine.js.
// Strings: bars split by "|", one token per grid step; "-" holds, "." rests.
// Drums: k kick, s snare, h hat, o open hat, c clap, t tom, z shaker.
// Layer 0 always plays; layers 1–2 fade in as a night grows dangerous.

export const songs = {
  // Title: a lantern-lit waltz feeling hidden inside 4/4, D dorian.
  title: {
    bpm: 72, swing: 0, bars: 8,
    chords: "Dm7 | G | Fmaj7 | C | Dm7 | Am7 | Bbmaj7 | C",
    tracks: [
      { inst: "pad", chordTrack: true, octave: 3, vel: 0.075 },
      { inst: "celesta", arp: [0, 2, 3, null, 2, 5, null, 3], res: 2, octave: 4, vel: 0.07 },
      { inst: "bass", bass: [0, null, null, null, null, null, 7, null], res: 2, octave: 2, vel: 0.17 },
      { inst: "marimba", res: 2, vel: 0.13, notes: "A4 - - D5 - - F5 - | E5 - - D5 - - B4 - | C5 - - - A4 - G4 - | E4 - - G4 - - - . | F4 - - A4 - - D5 - | C5 - - E5 - - G5 - | F5 - - D5 - - Bb4 - | C5 - - - - - . ." },
    ],
  },
  // Day: building and pondering. Sparse plucks over warm pads.
  day: {
    bpm: 88, swing: 0.12, bars: 8,
    chords: "Fmaj7 | Am7 | Bbmaj7 | C | Dm7 | Am7 | Gm7 | C7",
    tracks: [
      { inst: "pad", chordTrack: true, octave: 3, vel: 0.05 },
      { inst: "pizz", arp: [0, null, 2, 1, null, 3, null, 2], res: 2, octave: 4, vel: 0.085 },
      { inst: "bass", bass: [0, null, null, 0, null, 7, null, null], res: 2, octave: 2, vel: 0.17 },
      { inst: "celesta", res: 2, vel: 0.085, notes: "C5 - . A4 - . F5 - | E5 - - . . . C5 - | D5 - . F5 - . A5 - | G5 - - - . . . . | F5 - . D5 - . A4 - | C5 - - . . . E5 - | D5 - . Bb4 - . G4 - | E4 - - - . . . ." },
      { inst: "drums", res: 1, vel: 0.4, hits: "z...z.z.z...z.z. | z...z.z.z..zz.z." },
    ],
  },
  // Night: a driving minor ostinato. Melody and snare join when foes crowd in.
  night: {
    bpm: 124, swing: 0.04, bars: 16,
    chords: "Dm | Dm | Bb | C | Dm | F | Gm | A | Dm | Dm | Bb | F | Gm | Dm | Bb | A",
    tracks: [
      { inst: "pizz", arp: [0, 2, 3, 2, 4, 2, 3, 2], res: 2, octave: 3, vel: 0.1 },
      { inst: "bass", bass: [0, null, 0, null, 0, 0, null, 7], res: 2, octave: 2, vel: 0.22 },
      { inst: "pad", chordTrack: true, octave: 3, vel: 0.032 },
      { inst: "drums", res: 1, vel: 0.62, hits: "k..zz.z.k..zz.z. | k..zz.z.k.kzz.zt" },
      { inst: "reed", layer: 1, res: 2, vel: 0.055, notes: "A4 - - - D5 - E5 - | F5 - E5 - D5 - - - | D5 - - Bb4 - - F4 - | G4 - - - E4 - - - | A4 - - - D5 - F5 - | A5 - G5 - F5 - - - | G5 - F5 - D5 - Bb4 - | C#5 - - - E5 - - - | F5 - - E5 - - D5 - | A4 - - - . . D5 E5 | F5 - - D5 - - Bb4 - | A4 - - - C5 - - - | Bb4 - D5 - G5 - - - | F5 - D5 - A4 - - - | Bb4 - - D5 - - F5 - | E5 - - - C#5 - - -" },
      { inst: "drums", layer: 1, res: 1, vel: 0.5, hits: "....s..h....s..h | ....s..h....s.ss" },
      { inst: "celesta", layer: 2, arp: [3, 5, 4, 5, 6, 5, 4, 5], res: 1, octave: 5, vel: 0.034 },
      { inst: "drums", layer: 2, res: 1, vel: 0.55, hits: "h.hoh.hoh.hoh.ho | t..tt..tk.ktt.tt" },
      { inst: "brass", layer: 2, res: 4, vel: 0.045, notes: "D4 - - - | D4 - F4 - | Bb3 - - - | C4 - E4 - | D4 - - - | F4 - - - | G4 - D4 - | A3 - C#4 -" },
    ],
  },
  // Boss: heavier, half-time weight against a restless arpeggio.
  boss: {
    bpm: 136, swing: 0, bars: 8,
    chords: "Cm | Cm | Ab | G | Cm | Eb | Fm | G",
    tracks: [
      { inst: "bass", bass: [0, 0, null, 0, null, 0, 1, 0], res: 2, octave: 2, vel: 0.24 },
      { inst: "pizz", arp: [0, 1, 2, 3, 2, 1], res: 1, octave: 3, vel: 0.07 },
      { inst: "drums", res: 1, vel: 0.75, hits: "k...s.k.k.k.s..t | k...s.k.k.k.sttt" },
      { inst: "brass", res: 2, vel: 0.06, notes: "C4 - - - G4 - - Eb4 | D4 - C4 - - - . . | Ab3 - C4 - Eb4 - - - | D4 - - - B3 - - - | C4 - - - G4 - - C5 | Bb4 - - G4 - - Eb4 - | F4 - Ab4 - C5 - Ab4 - | G4 - - - B4 - - -" },
      { inst: "reed", layer: 1, res: 2, vel: 0.045, notes: "G5 - F5 Eb5 - - D5 - | Eb5 - - - C5 - - - | C5 - Eb5 - Ab5 - - G5 | G5 - - - . . . . | Eb5 - D5 C5 - - G4 - | Bb4 - - - Eb5 - - - | F5 - - Eb5 - - C5 - | D5 - - - B4 - - -" },
      { inst: "drums", layer: 2, res: 1, vel: 0.5, hits: "h.h.h.h.h.h.h.oo | hhhhh.h.hhhhtttt" },
      { inst: "celesta", layer: 2, arp: [3, 4, 5, 4], res: 1, octave: 5, vel: 0.03 },
    ],
  },
};

export const stingers = {
  victory: {
    bpm: 108,
    notes: [
      ["celesta", "D5", 0, 1], ["celesta", "F5", 1, 1], ["celesta", "A5", 2, 1], ["marimba", "D6", 3, 3], ["celesta", "C6", 6, 1], ["celesta", "D6", 7, 1],
      ["celesta", "F6", 8, 8], ["marimba", "A5", 8, 8], ["pad", "D4", 8, 9], ["pad", "F#4", 8, 9], ["pad", "A4", 8, 9], ["bass", "D3", 8, 8],
    ],
  },
  defeat: {
    bpm: 70,
    notes: [["celesta", "A5", 0, 2], ["celesta", "F5", 2, 2], ["celesta", "D5", 4, 2], ["marimba", "Bb4", 6, 4], ["pad", "G3", 6, 8], ["pad", "Bb3", 6, 8], ["pad", "D4", 6, 8], ["bass", "G2", 6, 8]],
  },
};
