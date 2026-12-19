// רשימת המשחקים שמופיעים בדף הבית.
// כל פעם שבונים משחק חדש - פשוט מוסיפים כאן אובייקט נוסף, וזהו.
//
// progressUnit (אופציונלי): מה סופרים בפס ההתקדמות של המשחק, למשל 'תיקים'.
// ברירת המחדל 'שלבים'. ה-id חייב להיות זהה ל-gameId שהמשחק שולח
// ל-reportProgress() - זה מה שמחבר את ההתקדמות לכרטיס.
//
// poster (אופציונלי): תמונה 2:1 שמחליפה את האמוג'י בראש הכרטיס. הפאנל גדל
// לגובה באנר רק בכרטיסים כאלה.
// video (אופציונלי, רק יחד עם poster): קליפ 2:1 במקום התמונה. נטען ומתנגן רק
// כשהכרטיס נכנס למסך, והפוסטר הוא מה שרואים לפני ובמצב "צמצום תנועה".
// איך מייצרים - ראו CLAUDE.md, פרק "וידאו על כרטיס".
export const GAMES = [
  {
    id: 'chess',
    emoji: '♞',
    name: 'ממלכת הקסמים - שחמט',
    description: 'לוח שחמט קסום בשלושה מצבים: עם כל חוקי השחמט, נגד המחשב, או חופשי לגמרי בלי חוקים. תפסי את המלך של היריבה!',
    playUrl: 'games/chess/index.html',
    instructionsUrl: 'games/chess/instructions.html',
    playLabel: 'כנסי לממלכה!',
    tags: ['משחק לשניים', 'נגד המחשב', 'חוקי קסם'],
    gradient: ['#C4B5FD', '#F0ABFC'],
  },
  {
    id: 'tasks',
    emoji: '🃏',
    name: 'משחק המשימות',
    description: '54 משימות מצחיקות: להגריל אחת במסך, או לשלוף קלף מחפיסה אמיתית ולמצוא אותו כאן. קפיצות, פנטומימה וחיבוקים.',
    playUrl: 'games/tasks/index.html',
    instructionsUrl: 'games/tasks/instructions.html',
    playLabel: 'שחקי עכשיו!',
    tags: ['לכל המשפחה', 'פעילות תנועה', '54 משימות'],
    gradient: ['#FDE68A', '#FCA5A5'],
  },
  {
    id: 'spaceinvaders',
    emoji: '👾',
    name: 'פולשי החלל',
    description: 'קרב חלל קלאסי: עצרי את פלישת החייזרים לפני שהם מגיעים לספינה שלך. מגנים, ניקוד ושיא אישי.',
    playUrl: 'games/spaceinvaders/index.html',
    instructionsUrl: 'games/spaceinvaders/instructions.html',
    playLabel: 'קדימה לחלל!',
    tags: ['חד-שחקן', 'ניקוד ושיא', 'קרב חלל'],
    gradient: ['#93C5FD', '#6EE7B7'],
  },
  {
    id: 'little-detective',
    emoji: '🕵️‍♀️',
    name: 'הבלשית הקטנה',
    description: '10 תיקי חקירה של היגיון: ארוניות שהתבלבלו, סוכן סודי מתחזה ומפתח אוצר. קראי רמזים, פסלי חשודים ופתרי בעצמך!',
    playUrl: 'games/Little-detective-new/index.html',
    instructionsUrl: 'games/Little-detective-new/instructions.html',
    playLabel: 'לחקירה!',
    progressUnit: 'תיקים',
    tags: ['חידות היגיון', '10 תיקים', 'גילאי 6-10'],
    gradient: ['#F2C14E', '#E8A0A0'],
    video: 'assets/cards/little-detective.mp4',
    poster: 'assets/cards/little-detective.webp',
  },
  {
    id: 'prophecy-maze',
    emoji: '📜',
    name: 'מבוך הנבואה',
    description: 'כותבים נבואה של צעדים: קדימה, שמאלה, ימינה. הדמות שלך מגשימה אותה עד לתיבת האוצר. 20 מבוכים בטירה עם חומות, בארות וחיות, ומטבעות לחנות הדמויות.',
    playUrl: 'games/prophecy-maze/index.html',
    instructionsUrl: 'games/prophecy-maze/instructions.html',
    playLabel: 'להגשים נבואה!',
    tags: ['חשיבה תכנותית', '20 שלבים', 'גילאי 5-9'],
    gradient: ['#5EEAD4', '#F0BD4A'],
    badge: 'חדש!',
    poster: 'assets/cards/prophecy-maze.webp',
  },
  {
    id: 'alfa-town',
    emoji: '🏙️',
    name: 'אלפא־טאון',
    description: 'עיר שנבנית ממילים: כל שלוש מילים שפותרים מביאות לעיר גשר, אריה או חללית. ארבע שכונות, שלוש רמות גיל, 120 מילים — ובלי שום דרך להפסיד.',
    playUrl: 'games/alfa-town/index.html',
    instructionsUrl: 'games/alfa-town/instructions.html',
    playLabel: 'לבנות עיר!',
    tags: ['אוצר מילים', '120 מילים', 'גילאי 5-10'],
    progressUnit: 'מילים',
    gradient: ['#F9A8D4', '#C4B5FD'],
    badge: 'חדש!',
    video: 'assets/cards/alfa-town.mp4',
    poster: 'assets/cards/alfa-town.webp',
  },
  {
    id: 'math-tower',
    emoji: '⚙️',
    name: 'מכונות המגדל',
    description: 'הממציא ננעל בראש מגדל של מכונות! מאזנים מאזניים, מחשבים ועולים קומה אחרי קומה. שני מסלולים: לפני כיתה א\' (36 קומות) וכיתה ג\' (12 קומות).',
    playUrl: 'games/math-tower/index.html',
    instructionsUrl: 'games/math-tower/instructions.html',
    playLabel: 'לתקן מכונות!',
    progressUnit: 'קומות',
    tags: ['חשבון', 'עד 36 קומות', 'גילאי 5-9'],
    gradient: ['#FCD34D', '#93C5FD'],
    badge: 'חדש!',
  },
  {
    id: 'cipher-rogue',
    emoji: '🐈‍⬛',
    name: 'פורצת הצללים הקטנה',
    description: 'צל, חתולת הצללים, פורצת עשר כספות במגדל. דורכים רק על אבנים שמתאימות לחוק של המנעול — זוגיים, כפולות, מחלקים והשלמה ל-100 — וכל צעד שגוי מעיר את השומר.',
    playUrl: 'games/cipher-rogue/index.html',
    instructionsUrl: 'games/cipher-rogue/instructions.html',
    playLabel: 'לפרוץ כספות!',
    progressUnit: 'כספות',
    tags: ['חשבון וכפל', '10 כספות', 'כיתות ב׳-ד׳'],
    gradient: ['#A78BFA', '#22D3EE'],
    badge: 'חדש!',
    video: 'assets/cards/cipher-rogue.mp4',
    poster: 'assets/cards/cipher-rogue.webp',
  },
  {
    id: 'double-trouble',
    emoji: '🏴‍☠️',
    name: 'Double Trouble',
    description: 'פיראטית קטנה מפליגה בין 16 איים ואוספת אוצרות של לוח הכפל. מובילים אותה לתיבה עם התשובה הנכונה, חופרים אחרי מטמונים ויורים בתותחים. בלי שעון ובלי לחץ.',
    playUrl: 'games/double-trouble/index.html',
    instructionsUrl: 'games/double-trouble/instructions.html',
    playLabel: 'מפליגים!',
    tags: ['לוח הכפל', '16 איים', 'כיתות ב׳-ג׳'],
    gradient: ['#22B8B0', '#F5B02E'],
    badge: 'חדש!',
    video: 'assets/cards/double-trouble.mp4',
    poster: 'assets/cards/double-trouble.webp',
  },
  {
    id: 'beat-trouble',
    emoji: '🎧',
    name: 'Beat Trouble',
    description: 'רקדנית היפ-הופ קטנה רוקדת ברחבי העיר ואוספת תשובות של חיבור וחיסור עד 20. מובילים אותה לבומבוקס הנכון, מוצאים זוגות על רחבת הריקוד וקופצים על קו המספרים. בלי שעון ובלי לחץ.',
    playUrl: 'games/beat-trouble/index.html',
    instructionsUrl: 'games/beat-trouble/instructions.html',
    playLabel: 'רוקדים!',
    tags: ['חיבור וחיסור', '16 שלבים', 'גן חובה-א׳'],
    gradient: ['#9B86D6', '#FF5FB4'],
    badge: 'חדש!',
    video: 'assets/cards/beat-trouble.mp4',
    poster: 'assets/cards/beat-trouble.webp',
  },
];

// משחקים שירדו מהפורטל. ההתקדמות וזמן המשחק של הבנות נשארו שמורים, ודף השיאים
// צריך שם להציג במקום id גולמי. בלי כרטיס ובלי קישור.
export const RETIRED_GAMES = [
  { id: 'code-a-bot', emoji: '🤖', name: 'מבוך הפקודות' }, // הוחלף ב-prophecy-maze, 19/12/2026
];
