// איך כל דמות נראית בפורטל: צבעים, איפה הפנים בתמונה, ומי זמינה בגרסה הזו.
// הדמויות עצמן והפריטים שלהן: assets/avatars/catalog.json (js/avatar-view.js).

// הדמויות של הגרסה הזו, לפי סדר התצוגה (החלטת אלעד, 24/12/2026).
// להוסיף דמות מאושרת = להוסיף אותה כאן. האלכימאי כבר מוכן בקטלוג. הפיראטית נוספה בבקשת אלעד, 24/12.
export const HERO_IDS = ['witch', 'dancer', 'ballerina', 'navigator', 'guardian', 'pirate'];

// c/d/l = צבע, צל, רקע. face = [מרכז x, מרכז y, קוטר] בפיקסלים של thumb.webp (גובה 400).
// body = מרכז הגוף ב-x, למסגרת האליפסה. התמונה לא נחתכת, רק מוצגת מתוך חלון.
export const HEROES = {
  witch: { c: '#B7A6EE', d: '#7462B4', l: '#D2C6F7', face: [80, 92, 176], body: 88 },
  dancer: { c: '#F5B27A', d: '#B5743C', l: '#FAD3B2', face: [86, 82, 184], body: 96 },
  ballerina: { c: '#F2A3BE', d: '#B0607E', l: '#F9CCDB', face: [112, 62, 140], body: 110 },
  navigator: { c: '#9CCBF0', d: '#5285AE', l: '#C7E3F8', face: [90, 54, 136], body: 92 },
  guardian: { c: '#B5D88F', d: '#74984E', l: '#D6EBBF', face: [138, 104, 214], body: 142 },
  inventor: { c: '#F6CB6E', d: '#B98A2F', l: '#FBE1A6', face: [74, 66, 156], body: 84 },
  alchemist: { c: '#C3B4F2', d: '#7462B4', l: '#D2C6F7', face: [100, 90, 180], body: 100 },
  pirate: { c: '#F0A08C', d: '#AF5D49', l: '#F8CABE', face: [100, 80, 170], body: 100 },
};

const FALLBACK = HEROES.witch;
export const lookOf = (id) => HEROES[id] || FALLBACK;
export const THUMB_HEIGHT = 400;

// הדמויות לבחירה: של הגרסה הזו, ועוד דמות שהשחקן כבר בחר או קנה לה משהו (הממציאה הייתה
// בחנות לפני הגרסה הזו), כדי שהחלפת דמות לא תאבד אותה.
export function heroesFor(catalog, { character, owned = [] } = {}) {
  const mine = (c) => c.id === character || c.items.some((i) => owned.includes(i.id));
  return [...HERO_IDS.map((id) => catalog.characters.find((c) => c.id === id)).filter(Boolean),
    ...catalog.characters.filter((c) => !HERO_IDS.includes(c.id) && mine(c))];
}
