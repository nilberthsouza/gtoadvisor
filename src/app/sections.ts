export const SECTIONS = [
  "Study",
  "Practice",
  "Analyze",
  "Range Builder",
  "Solutions",
  "Drills",
  "Settings",
] as const;

export type Section = (typeof SECTIONS)[number];
