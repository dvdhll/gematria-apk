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

// ---- --bundle: חבילת עדכון לאפליקציה (live update) ------------------------------
// node sync-www.js --bundle  → ../gematria/app-update/gematria-<build>.zip + latest.json,
// ואז פריסת האתר (wrangler) מעלה אותם. האפליקציה (מגרסה 26) בודקת את latest.json בכל פתיחה
// ומחליפה את התוכן שלה בפעם הבאה — בלי גוגל פליי. ה-zip הוא www *אחרי* ההתאמות של האפליקציה,
// לעולם לא האתר הגולמי: קוד שנטען בזמן ריצה כפוף לאותה מדיניות שדחתה את גרסה 22.
if (process.argv.includes('--bundle')) {
  const zlib = require('zlib'), crypto = require('crypto');
  if (!ver) { console.error('✗ אין גרסת בנייה ב-sw.js'); process.exit(1); }
  const files = [];
  const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name < y.name ? -1 : 1)) {
    const f = path.join(d, e.name), r = rel ? rel + '/' + e.name : e.name;   // תמיד '/' — לא '\\'
    e.isDirectory() ? walk(f, r) : files.push([r, fs.readFileSync(f)]); } };
  walk(DST, '');
  if (!files.some(([r]) => r === 'index.html')) { console.error('✗ אין index.html בשורש החבילה'); process.exit(1); }
  for (const [r, buf] of files) if (/\.(html|js|css|json)$/.test(r) && /\.apk\b|\/apk\b|class="settings-dl/.test(buf.toString('utf8'))) {
    console.error('✗ נמצא קישור APK בחבילה: ' + r + ' — אסור לפי מדיניות Google Play'); process.exit(1); }
  // zip מינימלי (deflate), בלי תלות חיצונית
  const loc = [], cen = []; let off = 0;
  for (const [r, buf] of files) {
    const name = Buffer.from(r, 'utf8'), data = zlib.deflateRawSync(buf, { level: 9 }), crc = zlib.crc32(buf);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(0x21, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(buf.length, 22); h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(0x21, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(buf.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    loc.push(h, name, data); cen.push(c, name); off += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(cen), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  const zip = Buffer.concat([...loc, cd, end]);
  const outDir = path.join(SRC, 'app-update'); fs.mkdirSync(outDir, { recursive: true });
  const zipName = 'gematria-' + ver + '.zip';
  // ה-zip מוגש כ-immutable והאפליקציה זזה רק כשמספר הבנייה עולה — אסור לדרוס חבילה קיימת בתוכן אחר
  const zp = path.join(outDir, zipName);
  if (fs.existsSync(zp) && !fs.readFileSync(zp).equals(zip)) {
    console.error('✗ ' + zipName + ' כבר קיים עם תוכן אחר — צריך להעלות את מספר ה-CACHE ב-sw.js (gematria-v' + ver + ')'); process.exit(1); }
  fs.writeFileSync(zp, zip);
  const checksum = crypto.createHash('sha256').update(zip).digest('hex');
  fs.writeFileSync(path.join(outDir, 'latest.json'), JSON.stringify({
    build: +ver, url: 'https://gematria.lishkod.app/app-update/' + zipName, checksum }, null, 1) + '\n');
  for (const f of fs.readdirSync(outDir)) if (/^gematria-\d+\.zip$/.test(f) && f !== zipName && +f.match(/\d+/)[0] < +ver - 3) fs.unlinkSync(path.join(outDir, f));
  console.log('✓ חבילת עדכון: app-update/' + zipName + ' (' + (zip.length / 1048576).toFixed(1) + 'MB, ' + files.length + ' קבצים) + latest.json');
  console.log('  להמשך: פריסת האתר מ-gematria/ (wrangler) מעלה אותה לאפליקציות.');
}
