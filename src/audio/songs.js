// Original compositions for the procedural sequencer.
// Melody / drum strings: bars separated by "|", one token per grid step.
// Notes: "D5" pitch, "-" hold, "." rest. Drums: k kick, s snare, h hat,
// o open hat, c clap, t tom, z shaker. Chords: one or two symbols per bar.
// Arp indices pick chord tones (3 = root an octave up); bass offsets are
// semitones above the chord root. Layer 0 always plays, layers 1–2 fade in
// with battle intensity.

export const songs = {
  menu: {
    bpm: 84,
    swing: 0.1,
    bars: 8,
    chords: "C | Am | F | G | C | Em | F G | C",
    tracks: [
      { inst: "pad", chordTrack: true, octave: 4, vel: 0.07 },
      {
        inst: "marimba",
        arp: [0, 2, 1, 2, 3, 2, 1, 2],
        res: 2,
        octave: 4,
        vel: 0.11,
      },
      { inst: "bass", bass: [0, null, null, null, 7, null, null, null], res: 2, octave: 2, vel: 0.2 },
      {
        inst: "celesta",
        res: 2,
        vel: 0.16,
        notes:
          "E5 - G5 - C6 - B5 A5 | A5 - - - E5 - - . | F5 - A5 - G5 - F5 E5 | D5 - - - G4 - - . | E5 - G5 - C6 - D6 E6 | B5 - - - G5 - - . | A5 - G5 F5 D5 - E5 F5 | C5 - - - - - . .",
      },
      { inst: "drums", res: 1, vel: 0.5, hits: "..z...z...z...z. | ..z...z...z.z.z." },
    ],
  },

  battle: {
    bpm: 118,
    swing: 0.14,
    bars: 16,
    chords:
      "Dm | Dm | Gm | A | Dm | Bb | Gm A | Dm | F | C | Dm | A | Bb | F | Gm A | Dm",
    tracks: [
      { inst: "pizz", bass: [0, null, 7, null, 12, null, 7, null], res: 2, octave: 2, vel: 0.34 },
      { inst: "marimba", arp: [2, null, 1, 0, null, 1, 3, null], res: 2, octave: 4, vel: 0.1 },
      { inst: "drums", res: 1, vel: 0.55, hits: "k...h...k.k.h... | k...h...k...h..h" },
      // Layer 1: the zombies have arrived.
      {
        inst: "reed",
        layer: 1,
        res: 2,
        vel: 0.12,
        notes:
          "D5 - - . A4 . D5 E5 | F5 - E5 D5 A4 - - . | Bb4 - D5 . G5 - F5 E5 | E5 - - . C#5 . E5 . | D5 - - . A4 . D5 E5 | F5 - G5 F5 D5 - Bb4 . | Bb4 D5 G5 . A4 C#5 E5 . | D5 - - - . . . . | A5 . F5 . C5 . F5 . | G5 - E5 . C5 - - . | F5 . D5 . A4 . D5 . | E5 - C#5 . A4 - - . | D5 . F5 . Bb5 - A5 . | A5 - G5 F5 C5 - - . | Bb4 D5 G5 . A4 C#5 E5 . | D5 - - - - . . .",
      },
      { inst: "drums", layer: 1, res: 1, vel: 0.5, hits: "....s.......s... | ....s.......s.s." },
      { inst: "pad", layer: 1, chordTrack: true, octave: 3, vel: 0.045 },
      // Layer 2: final wave / boss.
      { inst: "drums", layer: 2, res: 1, vel: 0.35, hits: "hzhzhzhzhzhzhzhz | hzhzhzhzhzhzt.tt" },
      {
        inst: "celesta",
        layer: 2,
        res: 2,
        vel: 0.06,
        notes:
          "D6 - - . A5 . D6 E6 | F6 - E6 D6 A5 - - . | Bb5 - D6 . G6 - F6 E6 | E6 - - . C#6 . E6 . | D6 - - . A5 . D6 E6 | F6 - G6 F6 D6 - Bb5 . | Bb5 D6 G6 . A5 C#6 E6 . | D6 - - - . . . . | A6 . F6 . C6 . F6 . | G6 - E6 . C6 - - . | F6 . D6 . A5 . D6 . | E6 - C#6 . A5 - - . | D6 . F6 . Bb6 - A6 . | A6 - G6 F6 C6 - - . | Bb5 D6 G6 . A5 C#6 E6 . | D6 - - - - . . .",
      },
    ],
  },

  storm: {
    bpm: 128,
    swing: 0.06,
    bars: 8,
    chords: "Em | C | Am | B | Em | C | D B7 | Em",
    tracks: [
      { inst: "pizz", bass: [0, 0, 12, 0, 0, 0, 12, 7], res: 2, octave: 2, vel: 0.3 },
      { inst: "marimba", arp: [0, 1, 2, 1, 3, 1, 2, 1], res: 2, octave: 4, vel: 0.08 },
      { inst: "drums", res: 1, vel: 0.55, hits: "k..hk..hk..hk.hh" },
      {
        inst: "reed",
        layer: 1,
        res: 2,
        vel: 0.12,
        notes:
          "E5 . B4 . E5 F#5 G5 . | G5 - F#5 E5 B4 - - . | A4 . C5 . E5 - D5 C5 | B4 - - . D#5 . F#5 . | E5 . B4 . E5 F#5 G5 B5 | C6 - B5 A5 G5 - E5 . | F#5 . A5 . F#5 . D#5 . | E5 - - - . . . .",
      },
      { inst: "drums", layer: 1, res: 1, vel: 0.55, hits: "....s.......s... | ....s.......sss." },
      { inst: "pad", layer: 1, chordTrack: true, octave: 3, vel: 0.05 },
      { inst: "drums", layer: 2, res: 1, vel: 0.35, hits: "hhohhhohhhohhhoh | hhohhhohtt.tt.tt" },
      {
        inst: "brass",
        layer: 2,
        res: 2,
        vel: 0.05,
        notes:
          "E4 - - - - - - - | E4 - - - G4 - - - | A4 - - - - - - - | B4 - - - - - - - | E4 - - - - - - - | E4 - - - G4 - - - | F#4 - - - D#4 - - - | E4 - - - - - - -",
      },
    ],
  },
};

// Short non-looping cues, scheduled once on the music bus.
export const stingers = {
  victory: {
    bpm: 132,
    notes: [
      ["marimba", "C5", 0, 1],
      ["marimba", "E5", 1, 1],
      ["marimba", "G5", 2, 1],
      ["celesta", "C6", 3, 3],
      ["marimba", "A5", 6, 1],
      ["marimba", "B5", 7, 1],
      ["celesta", "C6", 8, 8],
      ["celesta", "E6", 8, 8],
      ["pad", "C4", 8, 8],
      ["pad", "E4", 8, 8],
      ["pad", "G4", 8, 8],
      ["bass", "C3", 8, 6],
    ],
  },
  defeat: {
    bpm: 96,
    notes: [
      ["reed", "A4", 0, 2],
      ["reed", "G#4", 2, 2],
      ["reed", "G4", 4, 2],
      ["reed", "F#4", 6, 6],
      ["pizz", "D2", 12, 2],
      ["pizz", "D2", 14, 4],
      ["pad", "D3", 12, 8],
      ["pad", "F3", 12, 8],
      ["pad", "Ab3", 12, 8],
    ],
  },
  levelStart: {
    bpm: 140,
    notes: [
      ["marimba", "D5", 0, 1],
      ["marimba", "F5", 1, 1],
      ["marimba", "A5", 2, 1],
      ["celesta", "D6", 3, 4],
    ],
  },
};
