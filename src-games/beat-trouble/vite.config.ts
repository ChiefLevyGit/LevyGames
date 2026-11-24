import { defineConfig, type Plugin } from 'vite'

/**
 * `manifest.webmanifest` ו-`apple-touch-icon.png` שייכים לפורטל, לא למשחק.
 * מוזרקים כאן ב-`order: 'post'` כדי ש-Vite לא יעתיק אותם ל-assets/ של המשחק
 * וישבור את ה-PWA. אותו פתרון כמו בשאר משחקי ה-build (ראו CLAUDE.md של הריפו).
 */
const portalSharedLinks = (): Plugin => ({
  name: 'levygames-portal-shared-links',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => ({
      html,
      tags: [
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', href: '../../assets/apple-touch-icon.png' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'manifest', href: '../../manifest.webmanifest' },
          injectTo: 'head',
        },
      ],
    }),
  },
})

// base './' - אותו build רץ כתת-תיקייה בפורטל וגם בשורש דומיין.
export default defineConfig({
  base: './',
  plugins: [portalSharedLinks()],
  build: {
    assetsInlineLimit: (file) => (/\.(mp4|mp3)$/.test(file) ? false : undefined),
  },
})
