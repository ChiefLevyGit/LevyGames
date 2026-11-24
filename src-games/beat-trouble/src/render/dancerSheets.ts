// נוצר ע"י scripts/prepare_dancer.py - לא לערוך ידנית.
// גודל כל פריים באטלס, כמה פיקסלים מתחת לרגליים (bottomPad), וגובה הדמות העומדת (standH).
export interface SheetMeta { frames: number; cellW: number; cellH: number; bottomPad: number; standH: number }
export const DANCER_SHEETS = {
  turn: { frames: 12, cellW: 233, cellH: 426, bottomPad: 3, standH: 420 },
  walkFront: { frames: 8, cellW: 225, cellH: 428, bottomPad: 3, standH: 420 },
  walkBack: { frames: 5, cellW: 217, cellH: 427, bottomPad: 3, standH: 420 },
  walkSide: { frames: 8, cellW: 223, cellH: 427, bottomPad: 3, standH: 420 },
  happy: { frames: 6, cellW: 227, cellH: 426, bottomPad: 3, standH: 420 },
  oops: { frames: 4, cellW: 284, cellH: 427, bottomPad: 3, standH: 420 },
} as const satisfies Record<string, SheetMeta>;
