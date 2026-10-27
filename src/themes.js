// Presentation-only settings per level: colour grading, weather, soundtrack.
export const levelThemes = [
  { time: "清晨", mood: { tint: [1.05, 1.0, 0.9], saturation: 1.08, vignette: 0.3 }, weather: "pollen", music: "battle", rays: true },
  { time: "正午", mood: { tint: [1.03, 1.03, 0.98], saturation: 1.12, vignette: 0.28 }, weather: "petals", music: "battle" },
  { time: "午后起风", mood: { tint: [1.0, 1.0, 0.97], saturation: 1.02, vignette: 0.32 }, weather: "leaves", music: "battle" },
  { time: "阴天", mood: { tint: [0.9, 0.93, 1.0], saturation: 0.84, contrast: 1.05, vignette: 0.45 }, weather: "leaves", music: "storm" },
  { time: "雷雨", mood: { tint: [0.68, 0.76, 0.93], saturation: 0.72, contrast: 1.08, vignette: 0.58 }, weather: "rain", music: "storm" },
  { time: "黄昏", mood: { tint: [1.1, 0.8, 0.68], saturation: 0.95, contrast: 1.06, vignette: 0.55 }, weather: "fireflies", music: "storm" },
];

export const menuMood = { tint: [0.82, 0.88, 0.8], saturation: 0.75, vignette: 0.6 };
