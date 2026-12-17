// הקטלוג של חנות המטבעות. *כל* הפריטים כאן, והחנות בונה את עצמה מהם.
//
// להוסיף פריט = שורה אחת. ה-id נשמר בארנק של הילדה (wallet.v1), ולכן
// **אסור לשנות id של פריט קיים** - מי שכבר קנתה אותו תאבד אותו. מחיר, שם
// ואמוג'י אפשר לשנות בחופשיות.
//
// slot:
//   hat / face / pet  - חפץ אחד בכל פעם, "לובשים" אותו
//   theme             - צבע הרקע של החדר, אחד בכל פעם
//   decor             - קישוטים לחדר, אפשר כמה ביחד

export const CATEGORIES = [
  { id: 'hat', emoji: '👒', name: 'כובעים וקישוטי ראש', hint: 'אחד בכל פעם' },
  { id: 'face', emoji: '🕶️', name: 'משקפיים', hint: 'אחד בכל פעם' },
  { id: 'pet', emoji: '🐾', name: 'חיות מחמד', hint: 'החיה תמיד שמחה, גם כשלא באים כמה ימים' },
  { id: 'decor', emoji: '🧸', name: 'קישוטים לחדר', hint: 'אפשר כמה שרוצים' },
  { id: 'theme', emoji: '🎨', name: 'צבע החדר', hint: 'אחד בכל פעם' },
];

export const ITEMS = [
  // ראש
  { id: 'hat-flower', slot: 'hat', emoji: '🌸', name: 'פרח בשיער', price: 30 },
  { id: 'hat-bow', slot: 'hat', emoji: '🎀', name: 'סרט ורוד', price: 40 },
  { id: 'hat-cap', slot: 'hat', emoji: '🧢', name: 'כובע מצחייה', price: 40 },
  { id: 'hat-sun', slot: 'hat', emoji: '👒', name: 'כובע קיץ', price: 50 },
  { id: 'hat-top', slot: 'hat', emoji: '🎩', name: 'כובע קוסמת', price: 60 },
  { id: 'hat-grad', slot: 'hat', emoji: '🎓', name: 'כובע של חכמה', price: 90 },
  { id: 'hat-crown', slot: 'hat', emoji: '👑', name: 'כתר', price: 120 },

  // פנים
  { id: 'face-glasses', slot: 'face', emoji: '👓', name: 'משקפי קריאה', price: 40 },
  { id: 'face-sun', slot: 'face', emoji: '🕶️', name: 'משקפי שמש', price: 50 },
  { id: 'face-goggles', slot: 'face', emoji: '🥽', name: 'משקפי מדענית', price: 60 },

  // חיות מחמד
  { id: 'pet-hamster', slot: 'pet', emoji: '🐹', name: 'אוגר', price: 60 },
  { id: 'pet-turtle', slot: 'pet', emoji: '🐢', name: 'צב', price: 70 },
  { id: 'pet-bunny', slot: 'pet', emoji: '🐰', name: 'ארנב', price: 80 },
  { id: 'pet-parrot', slot: 'pet', emoji: '🦜', name: 'תוכי', price: 90 },
  { id: 'pet-puppy', slot: 'pet', emoji: '🐶', name: 'כלבלב', price: 100 },
  { id: 'pet-kitten', slot: 'pet', emoji: '🐱', name: 'חתלתול', price: 100 },
  { id: 'pet-unicorn', slot: 'pet', emoji: '🦄', name: 'חד-קרן', price: 200 },
  { id: 'pet-dragon', slot: 'pet', emoji: '🐉', name: 'דרקון קטן', price: 250 },

  // קישוטים
  { id: 'decor-plant', slot: 'decor', emoji: '🪴', name: 'עציץ', price: 30 },
  { id: 'decor-balloon', slot: 'decor', emoji: '🎈', name: 'בלון', price: 30 },
  { id: 'decor-yoyo', slot: 'decor', emoji: '🪀', name: 'יו-יו', price: 30 },
  { id: 'decor-teddy', slot: 'decor', emoji: '🧸', name: 'דובי', price: 40 },
  { id: 'decor-books', slot: 'decor', emoji: '📚', name: 'מדף ספרים', price: 40 },
  { id: 'decor-paint', slot: 'decor', emoji: '🎨', name: 'פינת ציור', price: 50 },
  { id: 'decor-moon', slot: 'decor', emoji: '🌙', name: 'מנורת ירח', price: 50 },
  { id: 'decor-picture', slot: 'decor', emoji: '🖼️', name: 'תמונה על הקיר', price: 60 },
  { id: 'decor-rainbow', slot: 'decor', emoji: '🌈', name: 'קשת', price: 80 },
  { id: 'decor-piano', slot: 'decor', emoji: '🎹', name: 'פסנתר', price: 120 },
  { id: 'decor-telescope', slot: 'decor', emoji: '🔭', name: 'טלסקופ', price: 150 },
  { id: 'decor-castle', slot: 'decor', emoji: '🏰', name: 'טירה קטנה', price: 200 },

  // צבע החדר. bg = רקע החדר בחנות
  { id: 'theme-sunset', slot: 'theme', emoji: '🌅', name: 'שקיעה', price: 60, bg: 'linear-gradient(160deg, #FED7AA, #FBCFE8)' },
  { id: 'theme-ocean', slot: 'theme', emoji: '🌊', name: 'ים', price: 60, bg: 'linear-gradient(160deg, #BAE6FD, #A7F3D0)' },
  { id: 'theme-forest', slot: 'theme', emoji: '🌳', name: 'יער', price: 60, bg: 'linear-gradient(160deg, #BBF7D0, #FEF08A)' },
  { id: 'theme-candy', slot: 'theme', emoji: '🍭', name: 'ממתקים', price: 80, bg: 'linear-gradient(160deg, #F5D0FE, #FBCFE8, #BAE6FD)' },
  { id: 'theme-space', slot: 'theme', emoji: '🌌', name: 'חלל', price: 150, bg: 'linear-gradient(160deg, #312E81, #6D28D9)', dark: true },
];

export const DEFAULT_THEME_BG = 'linear-gradient(160deg, #EDE9FE, #FDF2F8)';

export const itemById = (id) => ITEMS.find((item) => item.id === id) || null;
