#!/usr/bin/env node
/**
 * סנכרון www/ מתיקיית האתר — הרץ: node sync-www.js
 *
 * ה-APK צורב עותק של האפליקציה בתוכו (זה מה שמאפשר לו לעבוד בלי אינטרנט), ולכן הוא
 * לא מתעדכן מהאתר לבד. הסקריפט הזה מעתיק את קבצי האתר ומחיל את ההתאמות הייעודיות
 * ל-APK — כדי שלא נשכח אותן ידנית (ככה ה-www התיישן ב-11 גרסאות בפעם הקודמת).
 *
 * אחרי ההרצה:  git add www && git commit -m "sync www" && git push   → הבנייה והפרסום אוטומטיים.
 */
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'gematria');
const DST = path.resolve(__dirname, 'www');

// מה נכנס ל-APK. כל השאר (functions/, _headers, server.js, tests, node_modules,
// data/build_*.js …) נשאר בצד — הוא רלוונטי רק לאתר/לבנייה, לא לאפליקציה עצמה.
const FILES = ['index.html', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png',
               'icon-maskable-512.png', 'lishkod-logo.png'];
const DIRS  = ['css', 'js', 'fonts'];
const DATA  = ['verses.v2.json', 'values_list.json', 'meta.json', 'ge-toc.json'];   // ge-toc = יחידות הספרים לקישורי לשקוד (גם ב-precache של sw.js)   // data/ בלי סקריפטי הבנייה

// התאמות ייעודיות ל-APK, מוחלות על הקבצים אחרי ההעתקה
const PATCHES = [
  { file: 'index.html',
    name: 'class="median" על <html> (מסתיר לוגו לשקוד + באנר התקנה)',
    apply: s => s.replace(/<html([^>]*?)>/, (m, attrs) =>
      /class=/.test(attrs) ? m.replace(/class="([^"]*)"/, (_, c) => `class="${/\bmedian\b/.test(c) ? c : (c + ' median').trim()}"`)
                           : `<html${attrs} class="median">`),
    verify: s => /<html[^>]*class="[^"]*\bmedian\b/.test(s) },

  // ‼️ חובה — אל תסירו. גוגל דחתה את גרסה 22 (18.12.2026) בגלל השורה הזו:
  //    "Violation of Device and Network Abuse policy — Apps that cause users to download or
  //     install applications from unknown sources outside of Google Play are prohibited."
  //    Call Chain: "Auto enforced due to DDL scorer: net/http/response/apk"
  // הסורק האוטומטי של גוגל עוקב אחרי קישורים שבתוך האפליקציה. /apk מחזיר
  // Content-Type: application/vnd.android.package-archive — כלומר הורדת APK מחוץ לחנות,
  // וזה אסור מפורשות באפליקציה שמופצת ב-Play. **באתר הקישור נשאר** — המדיניות חלה על האפליקציה בלבד,
  // ומי שמגיע מהאתר או מוואטסאפ (טלפונים ללא דפדפן) ממשיך לקבל אותו.
  { file: 'index.html',
    name: 'הסרת הקישור להורדת APK (מדיניות Google Play — נשאר באתר)',
    apply: s => s.replace(/\s*<!--[^>]*?כתובת מוחלטת בכוונה[\s\S]*?-->\s*<div class="settings-dl">[\s\S]*?<\/div>/, ''),
    verify: s => !/settings-dl/.test(s) && !/\.apk/.test(s) },

  // המשך לקודם: ב-sw.js יש כלל שמוציא בקשות APK מהקאשינג. הוא לא קישור ולא הורדה, ולכן
  // כמעט בוודאות אינו מה שגוגל תפסה — אבל באפליקציה הוא קוד מת (אין בה יותר בקשה כזו),
  // ועדיף שהמילה לא תופיע שם בכלל. באתר הכלל נשאר ונחוץ: שם /apk באמת מוגש.
  { file: 'sw.js',
    name: 'הסרת כלל ה-APK מה-service worker (קוד מת באפליקציה)',
    apply: s => s.replace(/\n[^\n]*קובץ ההתקנה[^\n]*\n[^\n]*\.apk\$[^\n]*return;/, ''),
    verify: s => !/\.apk/.test(s) && /addEventListener\('fetch'/.test(s) },
];

const cp = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
const cpDir = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const f = path.join(from, e.name), t = path.join(to, e.name);
    e.isDirectory() ? cpDir(f, t) : cp(f, t);
  }
};

if (!fs.existsSync(SRC)) { console.error(`✗ לא נמצאה תיקיית האתר: ${SRC}`); process.exit(1); }

let n = 0;
for (const f of FILES) { const s = path.join(SRC, f); if (fs.existsSync(s)) { cp(s, path.join(DST, f)); n++; } }
for (const d of DIRS)  { const s = path.join(SRC, d); if (fs.existsSync(s)) { cpDir(s, path.join(DST, d)); n++; } }
for (const f of DATA)  { const s = path.join(SRC, 'data', f); if (fs.existsSync(s)) { cp(s, path.join(DST, 'data', f)); n++; } }
console.log(`✓ הועתקו ${n} פריטים מ-${path.basename(SRC)}/ ל-www/`);

for (const p of PATCHES) {
  const file = path.join(DST, p.file);
  const out = p.apply(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, out);
  if (!p.verify(out)) { console.error(`✗ ההתאמה נכשלה: ${p.name}`); process.exit(1); }
  console.log(`✓ הותאם: ${p.name}`);
}

// גרסת הבנייה = מספר ה-CACHE ב-sw.js (מקור אמת יחיד; APP_VERSION הוסר).
const ver = (fs.readFileSync(path.join(DST, 'sw.js'), 'utf8').match(/gematria-v(\d+)/) || [])[1];
console.log(`\n✓ www/ מסונכרן — גרסת בנייה ${ver || '?'}\n  להמשך:  git add www && git commit -m "sync www build ${ver || ''}" && git push`);
