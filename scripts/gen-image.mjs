#!/usr/bin/env node
// ייצור תמונה דרך Gemini ("ננו בננה") עם שומר תקציב.
//
// שימוש:
//   node scripts/gen-image.mjs --desc "witch base front" --out "Design.info/Design 2.0/witch/raw/base-front.png" \
//        --prompt "..." [--prompt-file p.txt] [--ref a.png,b.png] [--aspect 1:1] [--model gemini-2.5-flash-image] [--max-total 2.42] [--dry-run]
//   node scripts/gen-image.mjs --status        # כמה הוצא עד עכשיו
//
// GOOGLE_AI_STUDIO_API_KEY נטען מ-.env.local בשורש הריפו (מוחרג מגיט). המפתח נשלח רק
// בכותרת x-goog-api-key, לא ב-URL, ולא מודפס ולא נרשם בשום מקום.
//
// כל קריאה נרשמת ב-Design.info/Design 2.0/_ledger.json. לפני כל קריאה: אם הסכום אחרי
// הקריאה יעבור HARD_STOP_ILS - הסקריפט מסרב. מ-WARN_ILS - אזהרה בולטת.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const ENV_FILE = resolve(REPO_ROOT, ".env.local");
const LEDGER = resolve(REPO_ROOT, "Design.info/Design 2.0/_ledger.json");

export const ILS_PER_USD = 3.6; // שער קבוע. לשנות כאן אם צריך.
const BUDGET_ILS = 20; // התקציב הכולל שאלעד הגדיר
const HARD_STOP_ILS = 18; // מעל זה הסקריפט מסרב
const WARN_ILS = 15; // מכאן אזהרה בולטת

// מחיר לתמונה (דולר). Pro רק באישור מפורש של אלעד, ולכן דורש --allow-pro.
const MODELS = {
  "gemini-2.5-flash-image": { usdPerImage: 0.039, inPerM: 0.3, outPerM: 30 },
  "gemini-3-pro-image-preview": { usdPerImage: 0.134, inPerM: 2, outPerM: 120, pro: true },
};
const DEFAULT_MODEL = "gemini-2.5-flash-image";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, "");
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

function loadLedger() {
  if (!existsSync(LEDGER)) return { ilsPerUsd: ILS_PER_USD, budgetIls: BUDGET_ILS, hardStopIls: HARD_STOP_ILS, warnIls: WARN_ILS, entries: [] };
  return JSON.parse(readFileSync(LEDGER, "utf8"));
}

function saveLedger(ledger) {
  mkdirSync(dirname(LEDGER), { recursive: true });
  ledger.ilsPerUsd = ILS_PER_USD;
  ledger.budgetIls = BUDGET_ILS;
  ledger.hardStopIls = HARD_STOP_ILS;
  ledger.warnIls = WARN_ILS;
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n");
}

const totalIls = (ledger) => ledger.entries.reduce((s, e) => s + (e.ils || 0), 0);
const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

function banner(lines) {
  const bar = "!".repeat(64);
  console.warn(`\n${bar}\n${lines.map((l) => "!!  " + l).join("\n")}\n${bar}\n`);
}

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

const args = parseArgs(process.argv.slice(2));
const ledger = loadLedger();
const spent = totalIls(ledger);

if (args.status) {
  console.log(`הוצא: ${spent.toFixed(2)} ₪ מתוך ${BUDGET_ILS} ₪ (עצירה ב-${HARD_STOP_ILS}). קריאות: ${ledger.entries.length}`);
  process.exit(0);
}

const model = args.model || DEFAULT_MODEL;
const spec = MODELS[model];
if (!spec) {
  console.error(`מודל לא מוכר: ${model}. מוכרים: ${Object.keys(MODELS).join(", ")}`);
  process.exit(1);
}
if (spec.pro && !args["allow-pro"]) {
  console.error(`${model} הוא Pro ($${spec.usdPerImage}). מותר רק באישור של אלעד: הוסיפו --allow-pro.`);
  process.exit(1);
}

let prompt = args.prompt === true ? "" : args.prompt || "";
if (args["prompt-file"]) prompt = readFileSync(resolve(REPO_ROOT, args["prompt-file"]), "utf8").trim();
if (!prompt || !args.out || !args.desc) {
  console.error('חסר: --prompt (או --prompt-file), --out, --desc "תיאור קצר"');
  process.exit(1);
}

const refs = args.ref ? String(args.ref).split(",").map((p) => resolve(REPO_ROOT, p.trim())) : [];
for (const r of refs) if (!existsSync(r)) { console.error(`תמונת ייחוס לא נמצאה: ${r}`); process.exit(1); }

const outPath = resolve(REPO_ROOT, args.out);
const aspect = args.aspect || "1:1";

// --- שומר התקציב: לפני הקריאה ---
const estUsd = spec.usdPerImage;
const estIls = estUsd * ILS_PER_USD;
const after = spent + estIls;
console.log(`מודל: ${model} | ייחוס: ${refs.length} | יחס: ${aspect}`);
console.log(`מחיר משוער: $${estUsd} = ${estIls.toFixed(3)} ₪ | הוצא עד כה: ${spent.toFixed(3)} ₪ | אחרי הקריאה: ${after.toFixed(3)} ₪`);

if (after > HARD_STOP_ILS) {
  banner([`עצירה: הקריאה תביא את הסכום ל-${after.toFixed(2)} ₪, מעל תקרת ${HARD_STOP_ILS} ₪.`, "לא בוצעה קריאה. רק אלעד יכול להעלות את התקרה."]);
  process.exit(2);
}
// תקרה לסבב עבודה: --max-total <₪> = הסכום המצטבר המקסימלי שמותר להגיע אליו בריצה הזו.
if (args["max-total"] !== undefined) {
  const cap = Number(args["max-total"]);
  if (!(cap > 0) || after > cap + 1e-9) {
    banner([`עצירה: הקריאה תביא את הסכום ל-${after.toFixed(2)} ₪, מעל תקרת הסבב (${args["max-total"]} ₪).`, "לא בוצעה קריאה."]);
    process.exit(2);
  }
}
if (after >= WARN_ILS) {
  banner([`אזהרה: אחרי הקריאה ${after.toFixed(2)} ₪ מתוך ${BUDGET_ILS} ₪.`, `נשארו ${(HARD_STOP_ILS - after).toFixed(2)} ₪ עד העצירה.`]);
}

if (args["dry-run"]) {
  console.log(`[dry-run] ייווצר: ${outPath}`);
  console.log(`[dry-run] פרומפט (${prompt.length} תווים): ${prompt.slice(0, 300)}${prompt.length > 300 ? "…" : ""}`);
  process.exit(0);
}

// --- הקריאה ---
// בתוך פונקציה ולא process.exit(): ב-Windows/Node 24 יציאה מיידית אחרי fetch קורסת (UV_HANDLE_CLOSING).
async function main() {
  process.loadEnvFile(ENV_FILE);
  const apiKey = process.env.GOOGLE_AI_STUDIO_API_KEY;
  if (!apiKey) {
    console.error(`לא נמצא GOOGLE_AI_STUDIO_API_KEY ב-.env.local של הריפו`);
    return 1;
  }

  const parts = [];
  for (const r of refs) {
    parts.push({ inline_data: { mime_type: MIME[extname(r).toLowerCase()] || "image/png", data: readFileSync(r).toString("base64") } });
  }
  parts.push({ text: prompt });

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: aspect } },
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`שגיאת רשת: ${err.message}`);
    return 1;
  }

  const entry = {
    time: new Date().toISOString(),
    model,
    desc: String(args.desc),
    out: args.out,
    refs: refs.length,
    status: res.status,
  };

  if (!res.ok) {
    // קריאה שנכשלה בשרת לא מחויבת, אבל נרשמת לביקורת.
    const errText = (await res.text()).slice(0, 600);
    entry.usd = 0; entry.ils = 0; entry.error = errText;
    entry.cumulativeIls = round(spent);
    ledger.entries.push(entry);
    saveLedger(ledger);
    console.error(`שגיאה מ-Gemini (${res.status}): ${errText}`);
    return 1;
  }

  const data = await res.json();
  const usage = data.usageMetadata || {};
  const inTok = usage.promptTokenCount || 0;
  const outTok = usage.candidatesTokenCount || 0;
  const usdFromTokens = (inTok * spec.inPerM + outTok * spec.outPerM) / 1e6;
  const outParts = data.candidates?.[0]?.content?.parts || [];
  const img = outParts.find((p) => p.inlineData || p.inline_data);
  const text = outParts.filter((p) => p.text).map((p) => p.text).join(" ").slice(0, 300);

  // מחויב גם אם לא חזרה תמונה. רושמים את הגבוה מבין המחיר הקבוע והחישוב מהטוקנים.
  const usd = img ? Math.max(spec.usdPerImage, usdFromTokens) : usdFromTokens;
  entry.usd = round(usd, 5);
  entry.ils = round(usd * ILS_PER_USD, 5);
  entry.cumulativeIls = round(spent + entry.ils);
  entry.usage = { promptTokens: inTok, outputTokens: outTok, usdFromTokens: round(usdFromTokens, 5) };
  if (!img) {
    entry.error = `no image returned. finishReason=${data.candidates?.[0]?.finishReason || "?"} text=${text}`;
    ledger.entries.push(entry);
    saveLedger(ledger);
    console.error(`לא חזרה תמונה. ${entry.error}`);
    return 1;
  }

  const b64 = (img.inlineData || img.inline_data).data;
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, Buffer.from(b64, "base64"));
  ledger.entries.push(entry);
  saveLedger(ledger);
  console.log(`נשמר: ${outPath}`);
  console.log(`עלות: ${entry.ils.toFixed(3)} ₪ ($${entry.usd}) | מצטבר: ${entry.cumulativeIls.toFixed(3)} ₪ מתוך ${BUDGET_ILS} ₪`);
  if (text) console.log(`טקסט מהמודל: ${text}`);
  return 0;
}

process.exitCode = await main();
