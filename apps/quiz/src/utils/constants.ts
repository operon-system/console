export const COUNTDOWN_PRESETS = [0, 5, 10, 15, 30, 45] as const;
export const QUICK_SESSION_COUNTS = [20, 30, 40] as const;

export function optionLetter(idx: number): string {
  return String.fromCodePoint(65 + idx);
}
