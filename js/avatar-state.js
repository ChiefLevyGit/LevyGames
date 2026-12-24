// מי הדמות שלה ומה היא לובשת (avatar.v1, מתוייג-פרופיל). בלי כסף: מה *קנוי* יושב בארנק.
// משחקים קוראים מכאן כדי לצייר את הדמות. כותבים: בחירת השחקן (players.html) והחנות.

import { read, write } from './storage.js?v=2';

export const AVATAR_NS = 'avatar.v1';
const DEFAULT_CHARACTER = 'witch';

export async function readAvatar() {
  const raw = await read(AVATAR_NS, null);
  const ok = raw?.v === 1;
  return {
    v: 1,
    character: (ok && typeof raw.character === 'string' && raw.character) || DEFAULT_CHARACTER,
    worn: (ok && raw.worn && typeof raw.worn === 'object') ? raw.worn : {}, // { witch: ['witch-staff', ...] }
  };
}

// האם השחקן כבר בחר דמות. בלי זה readAvatar מחזיר ברירת מחדל, וזה לא אותו דבר.
export async function hasAvatar() {
  const raw = await read(AVATAR_NS, null);
  return raw?.v === 1 && typeof raw.character === 'string' && raw.character !== '';
}

export async function writeAvatar(state) {
  return write(AVATAR_NS, { v: 1, character: state.character, worn: state.worn });
}

// הדמות מהקטלוג + מה שהיא לובשת, אחרי ניקוי של מזהים שלא קיימים
export function resolveAvatar(catalog, state) {
  const char = catalog.characters.find((c) => c.id === state.character) || catalog.characters[0];
  const known = new Set(char.items.map((i) => i.id));
  const worn = Array.isArray(state.worn[char.id]) ? state.worn[char.id] : [];
  return { char, worn: new Set(worn.filter((id) => known.has(id))) };
}
