// הכותרת המשותפת בדף הפודקאסטים. להקשיב אפשר גם בלי לבחור שחקן, ולכן required: false.
import { currentPlayer, paintPlayer, $ } from '../js/portal.js?v=2';

currentPlayer({ required: false }).then((me) => {
  if (me) { paintPlayer(me); return; }
  document.querySelector('.coins').hidden = true;
  $('meChip').textContent = '👤';
}).catch((err) => console.warn('השחקן לא נטען', err));
