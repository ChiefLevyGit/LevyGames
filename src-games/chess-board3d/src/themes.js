// לכל רקע לוח משלו. המשבצות תמיד בגוון ביניים, כדי שגם הקרם וגם הסגול הכהה יבלטו עליהן.
// ground = צבע הקרקע בתמונה, למילוי בין האופק לפינות
export const THEMES = [
  { id: 'palace', name: 'ארמון השקיעה', ground: '#ccaad4', tiles: ['#ecdcf5', '#b48fd6'], frame: '#5b3f94', light: '#fff0e0', sun: 1.45 },
  { id: 'night', name: 'ליל הירח', ground: '#414797', tiles: ['#bcc6f0', '#7480cc'], frame: '#2a2263', light: '#dfe4ff', sun: 1.35 },
  { id: 'forest', name: 'יער קסום', ground: '#a3b68e', tiles: ['#e2ebbf', '#8db56f'], frame: '#6d4a2c', light: '#fff3d6', sun: 1.45 },
  { id: 'sea', name: 'לגונת הים', ground: '#b1e8e1', tiles: ['#d3f1ee', '#5fb6c4'], frame: '#22708c', light: '#fff6e6', sun: 1.45 },
  { id: 'snow', name: 'ממלכת השלג', ground: '#a7c8e1', tiles: ['#e0ecf9', '#8fb4e0'], frame: '#4870ac', light: '#f4f6ff', sun: 1.45 },
  { id: 'candy', name: 'ארץ הממתקים', ground: '#bfd8d1', tiles: ['#fbdde9', '#ee9dbd'], frame: '#93457a', light: '#fff2ea', sun: 1.45 },
];

export const VIEWS = [
  { id: 'high', name: 'גבוה', pitch: 1.0 },
  { id: 'top', name: 'מלמעלה', pitch: 1.3 },
  { id: 'low', name: 'נמוך', pitch: 0.74 },
];

// שם החומר במודל הוא תפקיד, והצבע שלו נקבע לפי הצד
export const SIDES = {
  w: { body: '#fff3dc', trim: '#e0a83e', dark: '#c98a2c', accent: '#f4667a', line: '#8a5413', ink: '#3a2415', shine: '#ffffff' },
  b: { body: '#4a3b78', trim: '#d9def2', dark: '#33265c', accent: '#7ee0c9', line: '#1b1238', ink: '#120b30', shine: '#ffffff' },
};
