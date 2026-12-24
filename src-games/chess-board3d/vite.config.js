import { defineConfig } from 'vite'

// ספרייה אחת (ES module), בלי hash בשם: games/chess/js/main.js מייבא אותה עם ?v=.
// המודל והרקעים ב-public/ מועתקים לידה, והמשחק מעביר את הכתובת שלהם ב-base.
export default defineConfig({
  build: {
    lib: { entry: 'src/board3d.js', formats: ['es'], fileName: () => 'board3d.js' },
    outDir: '../../games/chess/board3d',
    emptyOutDir: true,
  },
})
