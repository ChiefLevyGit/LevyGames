// נוצר ע"י scripts/prepare_assets.py - לא לערוך ידנית.
// גודל כל פריים באטלס, כמה פיקסלים מתחת לרגליים (bottomPad), וגובה הדמות העומדת (standH).
export interface SheetMeta { frames: number; cellW: number; cellH: number; bottomPad: number; standH: number }
export const PIRATE_SHEETS = {
  turn: { frames: 12, cellW: 224, cellH: 482, bottomPad: 1, standH: 479 },
  walkFront: { frames: 8, cellW: 160, cellH: 430, bottomPad: 3, standH: 420 },
  walkBack: { frames: 5, cellW: 190, cellH: 427, bottomPad: 3, standH: 420 },
  walkSide: { frames: 8, cellW: 179, cellH: 429, bottomPad: 3, standH: 420 },
  happy: { frames: 6, cellW: 201, cellH: 452, bottomPad: 3, standH: 420 },
} as const satisfies Record<string, SheetMeta>;
