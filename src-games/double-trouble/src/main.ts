import './style.css';
import { Game } from './Game.ts';
import { h } from './ui/dom.ts';
import { dropSplash, finishSplash, splashStats } from './ui/splash.ts';

const app = document.getElementById('app')!;

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

void (async function boot() {
  if (!webglAvailable()) {
    dropSplash();
    app.append(
      h(
        'div',
        { class: 'fallback' },
        h('p', {}, 'הדפדפן הזה לא תומך בתלת-ממד (WebGL).'),
        h('p', {}, 'נסו בכרום או בספארי מעודכנים.'),
      ),
    );
    return;
  }
  // הפונט צריך להיות טעון לפני שמציירים מספרים על הקוביות (canvas)
  try {
    await Promise.race([document.fonts.load('900 150px Rubik'), new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* ממשיכים עם פונט גיבוי */
  }
  const game = new Game(app);
  await game.boot(splashStats);
  await finishSplash();
  (window as unknown as { doubleTrouble: unknown }).doubleTrouble = game.debug();
})();
