/* ui.js — קישור הממשק למנוע */
(function () {
  'use strict';
  const G = window.Gem, S = window.GemSearch;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

  // רשימת שיטות ברמת המילה
  const METHODS = [
    { key: 'hechrechi', name: 'הכרחי', desc: 'הערך הרגיל', primary: true, fn: t => G.hechrechi(t) },
    { key: 'siduri',    name: 'סידורי', desc: 'מיקום האות 1–22', fn: t => G.siduri(t) },
    { key: 'katan',     name: 'קטן', desc: 'ספרה מצומצמת לכל אות', fn: t => G.katan(t) },
    { key: 'kidmi',     name: 'קדמי', desc: 'סכום מצטבר', fn: t => G.kidmi(t) },
    { key: 'katanMispari', name: 'קטן מספרי', desc: 'כל מילה מצומצמת לספרה', fn: t => G.katanMispari(t) },
    { key: 'katanAcharon', name: 'קטן מספרי אחרון', desc: 'צמצום לספרה בודדת', fn: t => G.katanMispariAcharon(t) },
    { key: 'gadol',     name: 'גדול', desc: 'סופיות 500–900', fn: t => G.hechrechi(t, { sofit: true }) },
    { key: 'milui',     name: 'מילוי (שמי)', desc: 'איות שם כל אות', miluiFam: true, fn: t => G.milui(t, miluiOpts) },
    { key: 'miluiMilui', name: 'מילוי המילוי', desc: 'איות שם האותיות של המילוי', miluiFam: true, fn: t => G.miluiMilui(t, miluiOpts) },
    { key: 'miluiTogether', name: 'מילוי ומילוי המילוי', desc: 'מילה ﬩ מילוי ﬩ מילוי המילוי', miluiFam: true, fn: t => G.miluiTogether(t, miluiOpts) },
    { key: 'imHakolel', name: 'עם הכולל', desc: 'הכרחי <span class="plus">﬩</span> 1', fn: t => G.imHakolel(t) },
    { key: 'mosaf',     name: 'מוסף', desc: 'הכרחי <span class="plus">﬩</span> מספר האותיות', fn: t => G.mosaf(t) },
    { key: 'merubaKlali', name: 'מרובע כללי', desc: 'הערך בריבוע', fn: t => G.merubaKlali(t) },
    { key: 'merubaPrati', name: 'מרובע פרטי', desc: 'סכום ריבועי האותיות', fn: t => G.merubaPrati(t) },
    { key: 'hakaah',    name: 'הכאה', desc: 'מכפלת האותיות', fn: t => G.hakaah(t) },
    // count: ספירה, לא ערך — בביטוי חשבוני לא מחילים עליה את הפעולה (מה זה "אותיות כפול
    // אותיות"?). היא תמיד סופרת את כל הקלט; סימני הפעולה ממילא מסוננים ע"י onlyLetters/words.
    { key: 'letterCount', name: 'מספר אותיות', desc: 'ספירת האותיות', count: true, fn: t => G.letterCount(t) },
    { key: 'wordCount',   name: 'מספר מילים', desc: 'ספירת המילים', count: true, fn: t => G.wordCount(t) },
  ];

  let currentText = '';
  let currentNum = 0;
  let currentExpr = null;    // {tokens} כשהקלט הוא ביטוי חשבוני, אחרת null
  let currentResult = null;  // תוצאת הביטוי בערך הכרחי (יכול להיות שבור/שלילי)

  // בחירת צורת המילוי ל-ה ו-ו (השאר קבוע). ברירת מחדל הא+וו = דוגמת "קשה" (552/882/1839).
  let miluiOpts = { he: 'הא', vav: 'וו' };
  try {
    const saved = JSON.parse(localStorage.getItem('gemMilui') || 'null');
    if (saved && G.MILUI_VARIANTS.ה.includes(saved.he) && G.MILUI_VARIANTS.ו.includes(saved.vav)) miluiOpts = saved;
  } catch (_) {}
  let openMethod = null;   // הכרטיס שהפירוט שלו פתוח כרגע (לרענון אחרי שינוי בורר)
  function setMiluiOpt(kind, val) {
    if (kind === 'he') miluiOpts.he = val; else miluiOpts.vav = val;
    try { localStorage.setItem('gemMilui', JSON.stringify(miluiOpts)); } catch (_) {}
    renderValues(G.onlyLetters(currentText));               // כל כרטיסי המילוי מתעדכנים
    if (openMethod && openMethod.miluiFam) showBreakdown(openMethod);  // גם הפירוט הפתוח
  }

  // ערך של שיטה עבור הקלט הנוכחי — דרך הביטוי אם יש, אחרת ישירות על הטקסט.
  // plain=true (שיטות ספירה) → תמיד על הטקסט המלא, בלי להחיל את הפעולה.
  function methodValue(fn, plain){
    return (currentExpr && !plain) ? G.evalExprWith(currentExpr.tokens, fn) : fn(currentText);
  }

  // פירוט ויזואלי של הביטוי בשיטה נתונה: "אב (3) ﬩ גד (7)".
  // sep — לשיטות ספירה, שבהן הפעולה לא מוחלת, מפרידים בנקודה במקום בסימן הפעולה.
  const OP_SYM = { '+':'﬩', '-':'−', '*':'×', '/':'÷', '^':'^' };
  // כיוון שורת הפירוט נקבע לפי התוכן, כמו בשדה הקלט: ביטוי שיש בו מילים נקרא
  // מימין לשמאל, ביטוי מספרי בלבד — משמאל לימין. כל טוקן מבודד (unicode-bidi:isolate)
  // כדי שהסדר יהיה הסדר הלוגי, והסוגריים ישבו במקומם ויקבלו את הצורה הנכונה.
  function exprLineCls(){
    return 'sub expr-line' + (currentExpr.tokens.some(t => t.type === 'word') ? ' rtl' : '');
  }

  function exprBreakdownHTML(fn, sep){
    const piece = t => {
      if (t.type === 'op') return `<span class="expr-op">${sep || OP_SYM[t.op]}</span>`;
      if (t.type === 'lp' || t.type === 'rp') return `<span class="expr-par">${t.type === 'lp' ? '(' : ')'}</span>`;
      if (t.type === 'num') return `<span class="expr-opnd" dir="ltr">${t.text}</span>`;
      return `<span class="expr-opnd">${t.text} <span class="expr-val" dir="ltr">(${fmtNum(fn(t.text))})</span></span>`;
    };
    const tk = currentExpr.tokens;
    // בלי רווח אחרי "(" ולפני ")", כדי שהסוגריים יידבקו לתוכן שלהם
    return tk.map((t, i) => {
      const glue = (i === 0 || t.type === 'rp' || tk[i - 1].type === 'lp') ? '' : ' ';
      return glue + piece(t);
    }).join('');
  }

  function isNumeric(s) { return /^\s*\d+\s*$/.test(s); }

  // המרה חיה בשדה: '+' → הפלוס העברי ﬩ (U+FB29), כמו בכל שאר האפליקציה.
  // בטוח: ﬩ הוא תו-מפריד ולא אות עברית חזקה, ולכן dir="auto" עדיין נותן LTR לביטוי
  // מספרי. שני התווים באורך יחידת-קוד אחת, אז מיקום הסמן נשמר. המנוע מנרמל ﬩→+ בחזרה.
  function heifyPlus(el) {
    if (el.value.indexOf('+') < 0) return;
    const pos = el.selectionStart;
    el.value = el.value.replace(/\+/g, '﬩');
    try { el.setSelectionRange(pos, pos); } catch (_) {}
  }

  function refresh() {
    const raw = $('mainInput').value;
    currentText = raw;
    const sb = $('searchBox'); if (sb) sb.classList.toggle('has-text', raw.length > 0);
    const expr = G.parseExpr(raw);
    currentExpr = expr.isExpr ? expr : null;
    const letters = G.onlyLetters(raw);
    if (currentExpr) {
      currentResult = G.evalExprWith(currentExpr.tokens, G.hechrechi);
      // ניתוח מספרי (חיפוש/ראשוניים/צורני) רק על תוצאה שלמה חיובית
      currentNum = Number.isInteger(currentResult) ? currentResult : 0;
    } else if (letters) {
      currentResult = null;
      currentNum = G.hechrechi(raw);
    } else if (isNumeric(raw)) {
      currentResult = null;
      currentNum = parseInt(raw.trim(), 10);
    } else {
      currentResult = null;
      currentNum = 0;
    }
    renderHeadline(letters);
    renderValues(letters);
    renderNumProps();
    renderRavList();
    autoFillPair();
    renderOps(letters);
    renderPrimes();
    renderFigurate();
    renderSeries();
    const sh = $('shareBtn'); if (sh) sh.hidden = !(currentText.trim() || currentNum);
    // עדכון ברירת מחדל לחיפוש + ריצה מחדש אם טאב החיפוש פתוח (הצבה תכנותית לא יורה input!)
    $('searchValue').value = currentNum;
    if (S.ready && !$('tab-search').hidden) runSearch();
  }

  // מילוי אוטומטי של ההכאה הפרטית: שתי מילים שוות-אורך במחשבון
  function autoFillPair() {
    if (currentExpr) return;   // בביטוי לא ממלאים אוטומטית את ההכאה הפרטית
    const ws = G.words(currentText);
    if (ws.length === 2 && G.onlyLetters(ws[0]).length === G.onlyLetters(ws[1]).length) {
      $('opA').value = ws[0];
      $('opB').value = ws[1];
    }
  }

  // מספר -> אותיות עבריות (238 -> רל"ח)
  function heLetters(n) {
    if (!Number.isInteger(n) || n < 1 || n > 9999) return '';
    let s = '', rest = n;
    const th = Math.floor(rest / 1000);
    if (th) { s += heLetters(th).replace(/["']/g, '') + '׳'; rest %= 1000; if (!rest) return s; }
    while (rest >= 400) { s += 'ת'; rest -= 400; }
    s += ['', 'ק', 'ר', 'ש'][Math.floor(rest / 100)] || ''; rest %= 100;
    if (rest === 15) s += 'טו';
    else if (rest === 16) s += 'טז';
    else {
      s += ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'][Math.floor(rest / 10)] || '';
      s += ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'][rest % 10] || '';
    }
    // גרשיים לפני האות האחרונה (אם אין כבר גרש אלפים בסוף)
    const letters = s.replace(/׳/g, '');
    if (letters.length > 1 && !s.endsWith('׳')) s = s.slice(0, -1) + '"' + s.slice(-1);
    else if (letters.length === 1 && !s.endsWith('׳')) s += "'";
    return s;
  }

  function renderHeadline(letters) {
    const h = $('headline');
    const heForm = heLetters(currentNum);
    if (currentExpr) {
      const isInt = Number.isInteger(currentResult);
      h.innerHTML = `<div class="big">${fmtNum(currentResult)}</div>
        <span class="big-label">תוצאה${isInt && heForm ? ' · ' + heForm : ''}</span>
        <div class="${exprLineCls()}">${exprBreakdownHTML(G.hechrechi)}</div>`;
    } else if (letters) {
      h.innerHTML = `<div class="big">${G.hechrechi(currentText)}</div>
        <span class="big-label">ערך הכרחי${heForm ? ' · ' + heForm : ''}</span>
        <div class="sub">${plural(G.letterCount(currentText), 'אות אחת', 'אותיות')} · ${plural(G.wordCount(currentText), 'מילה אחת', 'מילים')}</div>`;
    } else if (currentNum) {
      h.innerHTML = `<div class="big">${currentNum}</div><span class="big-label">מספר${heForm ? ' · ' + heForm : ''}</span>`;
    } else {
      h.innerHTML = `<div class="sub">הקלידו טקסט עברי, מספר, או פעולת חשבון — למשל <span dir="ltr">אב ﬩ גד</span> או <span dir="ltr">5 × 7</span></div>`;
    }
  }

  function renderValues(letters) {
    const grid = $('valuesGrid');
    grid.innerHTML = '';
    if (!letters) {
      const msg = currentExpr
        ? '— פעולה בין מספרים בלבד. הזינו מילה עברית כדי לראות את הפעולה בכל השיטות —'
        : '— הזן טקסט עברי כדי לראות את ערכי המילה —';
      grid.innerHTML = `<p class="sub" style="grid-column:1/-1;color:var(--muted)">${msg}</p>`;
      $('breakdown').hidden = true;
      return;
    }
    METHODS.forEach(m => {
      const v = methodValue(m.fn, m.count);
      const disp = fmtNum(v);
      const card = el('div', 'val-card' + (m.primary ? ' primary' : ''));
      card.innerHTML = `<div class="name">${m.name}</div><div class="value${String(disp).length > 9 ? ' long' : ''}">${disp}</div><div class="desc">${m.desc}</div>`;
      card.onclick = () => showBreakdown(m);
      grid.appendChild(card);
    });
  }

  function showBreakdown(m) {
    const b = $('breakdown');
    b.hidden = false;
    maybeRatePrompt();            // פעולה יזומה שהסתיימה — נקודת ההפעלה של באנר הדירוג
    // מצב ביטוי: הצג את הפעולה על-פני האופרנדים בשיטה זו
    if (currentExpr) {
      const value = methodValue(m.fn, m.count);
      const canSearch = Number.isInteger(value) && value >= 2 && value <= 500000;
      b.innerHTML = `<h4>${m.name}: <span class="hl">${fmtNum(value)}</span></h4>
        <div class="${exprLineCls()}">${exprBreakdownHTML(m.fn, m.count ? '·' : null)} ${m.count ? '→ סה״כ' : '='} <b class="hl">${fmtNum(value)}</b></div>` +
        (canSearch ? `<div class="search-link"><button class="chip" onclick="GemUI.searchFor(${value},'hechrechi')">🔍 מצא בתנ״ך מילים/פסוקים ששווים ${value}</button></div>` : '');
      return;
    }
    openMethod = m;
    // משפחת המילוי: בוררי ה/ו + פירוט לפי השיטה
    if (m.miluiFam) { showMiluiBreakdown(m); return; }
    const value = m.fn(currentText);
    let rows = '';
    // פירוט אות-אות עבור השיטות הישירות
    const perLetter = { hechrechi:'hechrechi', siduri:'siduri', katan:'katan', kidmi:'kidmi', gadol:'hechrechi' };
    if (perLetter[m.key]) {
      const field = perLetter[m.key], sofit = (m.key === 'gadol');
      const chips = [...G.onlyLetters(currentText)].map(ch =>
        `<div class="letter-chip"><span class="l">${ch}</span><span class="v">${G.letterValue(ch, field, sofit)}</span></div>`).join('');
      rows = `<div class="letters-row">${chips}</div>`;
    } else if (m.key === 'hakaah') {
      const parts = [...G.onlyLetters(currentText)].map(ch => G.letterValue(ch,'hechrechi'));
      rows = `<div class="sub">${parts.join(' × ')} = <b class="hl">${value}</b></div>`;
    } else if (m.key === 'merubaPrati') {
      const parts = [...G.onlyLetters(currentText)].map(ch => { const x=G.letterValue(ch,'hechrechi'); return `${x}²`; });
      rows = `<div class="sub">${parts.join(' <span class="plus">﬩</span> ')} = <b class="hl">${value}</b></div>`;
    }
    b.innerHTML = `<h4>${m.name}: <span class="hl">${value}</span></h4>${rows}
      <div class="search-link"><button class="chip" onclick="GemUI.searchFor(${value},'${m.key==='siduri'?'siduri':m.key==='katan'?'katan':m.key==='kidmi'?'kidmi':'hechrechi'}')">🔍 מצא בתנ״ך מילים/פסוקים ששווים ${value}</button></div>`;
  }

  // פירוט משפחת המילוי: בוררי ה/ו למעלה, ואז פירוט לפי השיטה.
  function showMiluiBreakdown(m) {
    const b = $('breakdown');
    maybeRatePrompt();            // כנ"ל — פירוט המילוי הוא פעולה יזומה
    const value = m.fn(currentText);
    const letters = G.onlyLetters(currentText);
    // בוררי צורת ה/ו
    const seg = (kind, active) => `<div class="milui-seg" data-kind="${kind}">` +
      G.MILUI_VARIANTS[kind === 'he' ? 'ה' : 'ו'].map(v =>
        `<button class="${v === active ? 'on' : ''}" data-val="${v}">${v}</button>`).join('') + `</div>`;
    const picker = `<div class="milui-pickers">
      <span class="milui-plabel">מילוי ה־</span>${seg('he', miluiOpts.he)}
      <span class="milui-plabel">מילוי ו־</span>${seg('vav', miluiOpts.vav)}</div>`;

    let rows = '';
    if (m.key === 'milui') {
      // צ׳יפ לכל אות: השם המלא + ערכו
      const chips = [...letters].map(ch => {
        const name = G.miluiTable(miluiOpts)[G.FINAL_TO_BASE[ch] || ch] || ch;
        return `<div class="letter-chip"><span class="l">${name}</span><span class="v">${G.hechrechi(name)}</span></div>`;
      }).join('');
      rows = `<div class="letters-row">${chips}</div>`;
    } else if (m.key === 'miluiMilui') {
      // שכבה 1 → שכבה 2
      const s1 = G.miluiSpell(currentText, miluiOpts);
      const chips = [...s1].map(ch => {
        const name = G.miluiTable(miluiOpts)[G.FINAL_TO_BASE[ch] || ch] || ch;
        return `<div class="letter-chip"><span class="l">${name}</span><span class="v">${G.hechrechi(name)}</span></div>`;
      }).join('');
      rows = `<div class="sub" style="margin-bottom:6px">איות המילוי: <b class="hl" dir="rtl">${s1}</b> (${G.milui(currentText, miluiOpts)})</div>
              <div class="letters-row">${chips}</div>`;
    } else { // miluiTogether
      const a = G.hechrechi(currentText), b1 = G.milui(currentText, miluiOpts), c = G.miluiMilui(currentText, miluiOpts);
      rows = `<div class="sub math">${a} <span class="plus">﬩</span> ${b1} <span class="plus">﬩</span> ${c} = <b class="hl">${value}</b></div>
              <div class="eq-note">המילה ﬩ מילוי ﬩ מילוי המילוי</div>`;
    }
    const canSearch = Number.isInteger(value) && value >= 2 && value <= 500000;
    b.innerHTML = `<h4>${m.name}: <span class="hl">${fmtNum(value)}</span></h4>${picker}${rows}` +
      (canSearch ? `<div class="search-link"><button class="chip" onclick="GemUI.searchFor(${value},'hechrechi')">🔍 מצא בתנ״ך מילים/פסוקים ששווים ${value}</button></div>` : '');
    b.querySelectorAll('.milui-seg button').forEach(btn =>
      btn.onclick = () => setMiluiOpt(btn.parentElement.dataset.kind, btn.dataset.val));
  }

  // ---- פעולות ----
  function renderOps(letters) {
    renderHakaahPratit();
    // ממוצע
    const avg = $('avgResult');
    if (currentExpr) {
      avg.innerHTML = '<span class="sub">— הממוצע חל על טקסט, לא על פעולת חשבון —</span>';
    } else if (letters) {
      const byL = G.memutza(currentText, 'letters');
      const byW = G.memutza(currentText, 'words');
      let extra = '';
      if (byL.integer) {
        // כנפיים של שני איברים סביב הממוצע? נציג את הממוצע כשלם.
        extra = `<div class="eq-note">הממוצע הוא מספר שלם: <b class="hl">${byL.avg}</b></div>`;
      }
      avg.innerHTML = `לפי אותיות: <span class="math">${byL.value} ÷ ${byL.count} = <b class="r-big">${round(byL.avg)}</b></span>` +
        (byW.count > 1 ? `<br>לפי מילים: <span class="math">${byW.value} ÷ ${byW.count} = <b class="hl">${round(byW.avg)}</b></span>` : '') + extra;
    } else avg.innerHTML = '<span class="sub">הזן טקסט.</span>';
    // נקודה אמצעית
    const mid = $('midResult');
    if (currentNum) {
      const mp = G.midpoint(currentNum);
      mid.innerHTML = mp.type === 'odd'
        ? `${currentNum} אי-זוגי ← נקודה אמצעית = <b class="r-big">${mp.middle}</b> <span class="sub">(סימון <span dir="ltr">${currentNum} ·&gt; ${mp.middle}</span>)</span>`
        : `${currentNum} זוגי ← אין נקודה אמצעית. יחס ״שלם וחצי״: <span dir="ltr">${currentNum} ↔ <b class="r-big">${mp.half}</b></span>`;
    } else mid.innerHTML = '<span class="sub">—</span>';
  }

  function renderHakaahPratit() {
    const a = $('opA').value, b = $('opB').value;
    const res = G.hakaahPratit(a, b);
    const box = $('opResult');
    if (res.error) { box.innerHTML = `<div class="eq-note">${res.error} (${res.len1} מול ${res.len2})</div>`; return; }
    const rows = res.parts.map(p => `<td>${p.a}·${p.b}<br><b class="math">${p.v1}×${p.v2}</b><br>${p.prod}</td>`).join('');
    box.innerHTML = `<table><tr>${rows}</tr></table>
      <div style="margin-top:8px">סכום = <b class="r-big">${res.total}</b></div>`;
  }

  // ═══ מראי מקום → ספריית לשקוד ═══
  // ספרי הרב שבארכיון הפתוח של מכון גל עיני, שממנו לשקוד קורא את ספריו. המזהה הוא
  // bookLinkId מ-galeinai.org.il/api/v1/books-tree.json — אותו מזהה שלשקוד משתמש בו
  // (ספר 'ge-<id>' בספרייה). רק כותרות שאומתו אחת-אחת מול העץ (19.12.2026), ורק ספרים
  // בכרך אחד: ספר רב-כרכי (יין משמח, מלכות ישראל, מעין גנים) מחייב לפענח את הכרך מתוך
  // מראה המקום, ובינתיים נשאר טקסט רגיל.
  const LIB_BOOKS = [
    ['שבעים פני חן', 'n4116'],
    ["סוד הוי' ליראיו", '2014998464'],
    ["סוד ה' ליראיו", '2014998464'],     // כך הוא מקוצר ברשימה
    ['שערי אהבה ורצון', '1580223597'],
    ['שכינה ביניהם', '2700951686'],
    ['אשא עיני', '3054709022'],
    ['תשובת השנה', '646460661'],
    ['לב לדעת', '2267554633'],
  ];
  // #library/ge-<id>: היום לשקוד פותח בזה את דף הבית של הספרייה (הוא מזהה רק את
  // הקידומת #library). כשלשקוד יוסיף ניתוב לספר בודד — אותו קישור ייפתח ישר בספר,
  // בלי לשנות כאן דבר.
  const libBookUrl = (id, unit, head) => 'https://lishkod.app/#library/ge-' + id +
    (unit ? '/' + (typeof unit === 'string' ? encodeURIComponent(unit) : unit) + (head ? '/' + encodeURIComponent(head) : '') : '');

  // LIBREF-START — כיוון הקישור ליחידה (מאמר / שער / פרק) בתוך הספר.
  // הפורמט של לשקוד (שיחת התיקונים, 19.12.2026): #library/<bookId>/<unit>, unit = המקום
  // (מ-1) ברשימת היחידות של הספר — data/ge-toc.json, שהם שלחו. יחידה חסרה או לא מוכרת →
  // הספר נפתח בתוכן העניינים, כך שקישור לספר בלבד תמיד בטוח.
  // הכלל: מכוונים ליחידה רק בהתאמה ודאית. כל ספק (כולל ??? בטקסט) → קישור לספר בלבד.
  // שבעים פני חן: היחידות = תוכן העניינים באתר גל עיני (דבר המערכת, פתח דבר, הקדמה, פן א–ע).
  // הקישור לפי שם היחידה (#library/ge-n4116/פן לז), לא לפי מיקום: לשקוד ימספרו את היחידות לפי ה-API
  // כשהטקסט יגיע, וימפו את ge-n4116 למזהה הסופי (שיחת התיקונים, 19.12.2026). הרשימה כאן רק לאימות.
  // מה שמתחת ליחידה (פרק בתוך מאמר, הערה) לא ניתן לכתובת — נשאר כטקסט ליד הקישור.
  let GE_TOC = null;
  const _GEM = {א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ל:30,מ:40,נ:50,ס:60,ע:70};
  // הוי' / ה' — אותו שם בשני כתיבים ("עבדו את הוי' בשמחה" מול "עבדו את ה׳ בשמחה")
  const _heNorm = t => t.replace(/[\u0591-\u05C7]/g, '').replace(/הוי['׳]/g, 'ה').replace(/[^א-ת]/g, '');
  // "לו. גדולה תשובה…" → "גדולה תשובה…";  "פרק ב: דברי אהבה וחסד" → "דברי אהבה וחסד"
  const _stripGate = t => t.replace(/^[א-ת]{1,2}\.\s*/, '').replace(/^(?:פרק [א-ת]{1,2}|הקדמה):\s*/, '');
  // שם מאמר/שער בתוך מירכאות; גרשיים בתוך מילה ("בטנת"א") אינם סוגרים
  const _QUOTED = /["״“]((?:[^"״”]|["״](?=[א-ת]))+)["״”](?![א-ת])/;
  function unitByName(units, name) {
    const n = _heNorm(name);
    if (n.length < 3) return 0;
    const norm = units.map(u => _heNorm(_stripGate(u)));
    let i = norm.indexOf(n);
    if (i < 0) i = norm.findIndex(u => u.length === n.length + 1 && u.startsWith(n));   // אות הערה בסוף הכותרת
    if (i < 0 && n.length >= 8) {                                                       // רק תחילת כותרת ארוכה — ורק אם יחידה
      const hits = norm.map((u, k) => u.startsWith(n) ? k : -1).filter(k => k >= 0);
      if (hits.length === 1) i = hits[0];
    }
    return i < 0 ? 0 : i + 1;
  }
  // before/after = הטקסט שלפני ואחרי שם הספר, באותו מראה מקום (עד ';' או ספר אחר)
  function libUnit(id, before, after) {
    const book = GE_TOC && GE_TOC['ge-' + id];
    if (!book) return 0;
    const u = book.units;
    if (id === 'n4116') {                                              // שבעים פני חן — קישור לפי שם: 'פן X' / 'הקדמה'
      if (/הקדמ[הת]\s*ל?\s*$/.test(before)) return 'הקדמה';
      const m = after.match(/^\s*(?:סוף\s+)?פן\s+([א-ע]{1,2})(?![א-ת"״])/);
      const v = m ? [...m[1]].reduce((s, c) => s + _GEM[c], 0) : 0;
      return v >= 1 && v <= 70 && u[v + 2].startsWith('פן ' + m[1] + ' ') ? 'פן ' + m[1] : 0;
    }
    if (after.includes('???')) return 0;                               // (בשבעים פני חן ה-??? הוא רק מספר ההערה)
    if (id === '2700951686') {                                          // שכינה ביניהם
      if (/הקדמת\s*$/.test(before)) return 1;
      const m = after.match(/^\s*פ["״]?([א-ט])(?![א-ת"״])/);
      if (m) {
        const k = u.findIndex(t => t.startsWith('פרק ' + m[1] + ':'));
        return k < 0 ? 0 : k + 1;
      }
    }
    if (id === '2014998464') {                                          // סוד הוי' ליראיו — שער
      let m = after.match(/^\s*ש([א-ת]?)["״]([א-ת])(?![א-ת])/) || after.match(/^\s*שער\s+([א-ת]?)([א-ת])(?=[\s.,]|$)/);
      if (m) {
        const k = u.findIndex(t => t.startsWith(m[1] + m[2] + '. '));
        return k < 0 ? 0 : k + 1;
      }
      const rest = after.replace(/^[\s,]*(?:שער|נספח)\s*/, '');
      if (/^[\s,]*(?:שער|נספח)/.test(after)) {                         // שער "X" / נספח "X"
        const q = rest.match(_QUOTED);
        return q && rest.search(_QUOTED) === 0 ? unitByName(u, q[1]) : 0;
      }
      const head = _heNorm(after.split(/\s+פ["״]|\s+הערה|\s+אות|[.(]/)[0]);   // ", תפלה קודם הלמוד פ"ו"
      const k = head.length >= 6 ? u.findIndex((t, j) => j < 5 && _heNorm(t) === head) : -1;
      return k < 0 ? 0 : k + 1;
    }
    // אסופות מאמרים: מאמר "X" / ביאור למאמר "X" / תחלת המאמר "X"
    // ("ביאורים למאמר "X"" → היחידה "X – ביאורים", כשיש כזו); גם שם במירכאות מיד אחרי הספר
    const m = after.match(/^[\s,]*(?:ראה\s+)?(?:(ביאורים|באורים|ביאור|באור)\s+ל|תחלת\s+ה)?(?:מאמר)?\s*(?=["״“])/);
    if (!m) return 0;
    const q = after.slice(m[0].length).match(_QUOTED);
    if (!q || after.slice(m[0].length).search(_QUOTED) !== 0) return 0;
    if (m[1] && /ים$/.test(m[1])) {
      const nb = _heNorm(q[1]);
      const k = u.findIndex(t => { const n = _heNorm(t); return n === nb + 'ביאורים' || n === nb + 'באורים'; });
      if (k >= 0) return k + 1;
    }
    return unitByName(u, q[1]);
  }
  // פרק בתוך היחידה → מקטע שלישי: #library/<book>/<unit>/<heading>. heading = טקסט הכותרת כפי שהוא
  // בטקסט — אותיות בלי גרש (שיחת התיקונים של לשקוד, 19.12.2026). כותרת שלא נמצאה → ראש היחידה,
  // כך שהנפילה בטוחה. רק בספרים שבהם אומת שהפרקים הם כותרות בטקסט:
  //   סוד הוי' ליראיו — פרקי שער הם כותרות "ב".."כג"; לפרק א אין כותרת → נשארים ביחידה.
  const LIB_HEAD_BOOKS = new Set(['2014998464']);
  //   ספרי המאמרים — לא אחידים: רק פרקים שלשקוד בדקו מול הטקסט המרונדר (19.12.2026).
  //   לא קיימים שם ולכן נשארים ביחידה: אשא עיני 16/ז, 24/ח; שערי אהבה ורצון 8/יב.
  //   פרק חדש שיופיע ברשימה — לשלוח לשיחת התיקונים של לשקוד לבדיקה לפני שמוסיפים.
  const LIB_HEAD_OK = new Set([
    '3054709022/16/ג', '3054709022/25/ד',        // אשא עיני
    '2267554633/4/ו', '2267554633/4/ח',          // לב לדעת
    '1580223597/7/ב',                            // שערי אהבה ורצון
    '646460661/12/ט',                            // תשובת השנה
  ]);
  function libChapter(id, unit, after) {
    const gates = LIB_HEAD_BOOKS.has(id);
    // בסוד הוי' ליראיו — רק בשער ממוספר ("א. …"–"נ. …"), לא בפתיחה/הקדמה/תפלה ולא בנספח
    const ut = (GE_TOC['ge-' + id].units[unit - 1] || '');
    if (gates && !/^[א-ת]{1,2}\. /.test(ut)) return '';
    const t = after.split('(')[0].replace(_QUOTED, ' ');               // בלי הסוגריים הפנימיים ושם המאמר
    const m = t.match(/(?:^|[\s,.])פ([א-ת]?)["״]([א-ת])(?![א-ת])/);
    if (!m) return '';
    const h = m[1] + m[2];
    if (!gates) return LIB_HEAD_OK.has(id + '/' + unit + '/' + h) ? h : '';
    return h === 'א' ? '' : h;
  }
  // LIBREF-END
  const _escRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const LIB_RE = new RegExp(LIB_BOOKS.map(([t]) => _escRe(t)).sort((a, b) => b.length - a.length).join('|'), 'g');
  const LIB_ID = Object.fromEntries(LIB_BOOKS);

  // מקשר כותרת רק כשהיא בתוך סוגריים — שם יושבים מראי המקום. מחוץ לסוגריים אותן
  // מילים הן לפעמים חלק מהגימטריא עצמה ("<b>בשר</b> עולה <b>שכינה ביניהם</b>"), ושם
  // קישור היה שגוי. גם בתוך סוגריים לא נוגעים בטקסט מודגש — מודגש הוא ביטוי מחושב.
  function linkLibRefs(html) {
    let out = '', depth = 0, bold = 0, buf = '';
    const flush = () => {
      if (!buf) return;
      out += (depth > 0 && bold === 0)
        ? buf.replace(LIB_RE, (t, off, all) => {
            const id = LIB_ID[t];
            const before = all.slice(0, off).split(';').pop();
            let after = all.slice(off + t.length).split(';')[0];
            LIB_RE.lastIndex = 0;
            const next = after.search(LIB_RE);                 // ספר נוסף באותו מראה מקום
            if (next >= 0) after = after.slice(0, next);
            const unit = libUnit(id, before, after);
            return `<a class="lib-ref" href="${libBookUrl(id, unit, typeof unit === 'number' && unit ? libChapter(id, unit, after) : '')}">${t}</a>`;
          })
        : buf;
      buf = '';
    };
    for (let i = 0; i < html.length; i++) {
      const ch = html[i];
      if (ch === '<') {                       // תג HTML — מעתיקים כמו שהוא, ועוקבים אחרי <b>
        flush();
        const j = html.indexOf('>', i);
        const tag = j < 0 ? html.slice(i) : html.slice(i, j + 1);
        if (/^<b[\s>]/i.test(tag)) bold++;
        else if (/^<\/b>/i.test(tag)) bold = Math.max(0, bold - 1);
        out += tag; i = j < 0 ? html.length : j; continue;
      }
      if (ch === '(') { flush(); depth++; out += ch; continue; }
      if (ch === ')') { flush(); depth = Math.max(0, depth - 1); out += ch; continue; }
      buf += ch;
    }
    flush();
    return out;
  }

  // רשימת הערכים של הרב ("ערכים ומראי מקומות") — נטענת פעם אחת
  let VALUES_LIST = null;
  let VALUES_KEYS = [];   // המספרים ברשימה, ממוינים — לדפדוף לפי מספרים
  function loadValuesList() {
    // רשימת היחידות של ספרי הספרייה — לא חובה: בלעדיה הקישורים מובילים לספר עצמו
    const toc = fetch('data/ge-toc.json').then(r => r.json()).then(t => { GE_TOC = t.books || null; }).catch(() => {});
    fetch('data/values_list.json')
      .then(r => r.json())
      .then(d => toc.then(() => d))
      .then(d => {
        VALUES_LIST = d;
        VALUES_KEYS = Object.keys(d).map(Number).sort((a, b) => a - b);
        renderRavList();
      })
      .catch(() => {});
  }
  function gotoNum(n) {
    $('mainInput').value = String(n);
    refresh();
  }
  function renderRavList() {
    const box = $('ravList');
    if (!box || !VALUES_LIST) return;
    const n = currentNum;
    if (!n) { box.hidden = true; box.innerHTML = ''; return; }
    const entries = VALUES_LIST[n] || [];
    // דפדוף לפי מספרים: הקודם/הבא שיש להם ערכים ברשימה
    const prev = [...VALUES_KEYS].reverse().find(k => k < n);
    const next = VALUES_KEYS.find(k => k > n);
    // RTL: "הקודם" בימין עם חץ ימינה בצד החיצוני; "הבא" בשמאל עם חץ שמאלה
    const nav =
      `<div class="rav-nav">
        ${prev ? `<button class="rav-go" data-go="${prev}">${prev} ›</button>` : '<span></span>'}
        <span class="rav-nav-label">דפדוף ברשימה לפי מספרים</span>
        ${next ? `<button class="rav-go" data-go="${next}">‹ ${next}</button>` : '<span></span>'}
      </div>`;
    box.hidden = false;
    box.innerHTML = `<h4>ערכים · <span class="hl">${n}</span></h4>` +
      (entries.length
        ? entries.map(e => `<div class="rav-entry">${linkLibRefs(e)}</div>`).join('')
        : `<div class="rav-entry sub" style="color:var(--muted)">אין ערכים למספר ${n} ברשימה.</div>`) +
      nav +
      `<div class="rav-src"><span class="rav-attr">את הערכים האלה לימד הרב יצחק גינזבורג</span>` +
      `<span class="rav-ed">מתוך רשימת הערכים (אלול תשפ"ו)</span></div>`;
    box.querySelectorAll('.rav-go').forEach(b => b.onclick = () => gotoNum(parseInt(b.dataset.go, 10)));
    // הקישורים נבנים בכל רינדור, אחרי ש-initLishkodLinks כבר רץ — לכן ההאזנה כאן,
    // אחרת באפליקציה הם היו מנווטים בתוך ה-WebView גם כשלשקוד מותקנת.
    box.querySelectorAll('a.lib-ref').forEach(a => a.addEventListener('click', ev => {
      ev.preventDefault(); openLishkod(a.href);
    }));
  }

  // פס תכונות המספר במסך הראשי (מתחת לרשת הערכים)
  function renderNumProps() {
    const box = $('numProps');
    const n = currentNum;
    if (!n || n < 2) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;

    const f = G.factorize(n);
    const prime = G.isPrimeNum(n);
    const dv = G.divisorsOf(n);
    const ys = G.yesod(n);
    const mk = G.makor(n);

    const items = [];
    if (prime) {
      const idx = G.primeIndex(n);
      items.push(`<span class="np-item np-prime">ראשוני!${idx ? ` ה-<b>${idx}</b> בסדרה` : ''}</span>`);
    } else {
      items.push(`<span class="np-item"><span class="np-label">פירוק</span><b class="math">${f.map(x => x.p + sup(x.k)).join('×')}</b></span>`);
    }
    items.push(`<span class="np-item"><span class="np-label">סכום מחלקים</span><b>${dv.sum}</b></span>`);
    if (!prime && ys != null) items.push(`<span class="np-item"><span class="np-label">יסוד</span><b>${ys}</b></span>`);
    if (mk && !prime) items.push(`<span class="np-item"><span class="np-label">מקור</span><b>${mk.value}</b></span>`);
    if (mk && !prime && ys != null) items.push(`<span class="np-item"><span class="np-label">יסוד<span class="plus">﬩</span>מקור</span><b>${ys + mk.value}</b></span>`);
    // זיהוי צורני — רק אם יש
    const figs = G.identifyFigurate(n);
    figs.forEach(h => items.push(`<span class="np-item np-fig">${G.FIGURATE[h.type].he} ה-${h.index}</span>`));

    box.innerHTML = `<span class="np-title">המספר ${n}:</span> ${items.join('')} <button class="np-more">לפרטים ←</button>`;
    box.querySelector('.np-more').onclick = () => { switchTab('primes'); history.replaceState(null, '', '#primes'); };
  }

  // ---- ראשוניים ----
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sup = k => k === 1 ? '' : String(k).split('').map(d => SUP[+d]).join('');
  // כפתור חיפוש-בתנ"ך קטן ליד תוצאה
  const findBtn = v => (v >= 2 && v <= 500000)
    ? ` <button class="chip mini-find" onclick="GemUI.searchFor(${v},'hechrechi')">🔍 ${v} בתנ״ך</button>` : '';

  function renderPrimes() {
    const n = currentNum;
    const boxes = ['primeFactor','primeDivisors','primeYesod','primeMakor','primeYM'];
    if (!n || n < 2) { boxes.forEach(id => $(id).innerHTML = '<span class="sub">הזן טקסט או מספר (2 ומעלה).</span>'); return; }

    const f = G.factorize(n);
    // פירוק
    if (G.isPrimeNum(n)) {
      const idx = G.primeIndex(n);
      $('primeFactor').innerHTML = `<b class="r-big">${n}</b> ראשוני!` +
        (idx ? ` <span class="eq-note" style="display:inline-block">ה-<b>${idx}</b> בסדרת הראשוניים (כשמונים את 1: 1, 2, 3, 5, 7, 11…)</span>` : '');
    } else {
      $('primeFactor').innerHTML = `<span class="math">${n} = <b class="r-big">${f.map(x => x.p + sup(x.k)).join(' × ')}</b></span>`;
    }

    // מחלקים
    const dv = G.divisorsOf(n);
    const many = dv.list.length > 48;
    $('primeDivisors').innerHTML =
      `<div class="series-list">${(many ? dv.list.slice(0, 48) : dv.list).join(' ')}${many ? ' …' : ''}</div>
       <div style="margin-top:6px">${dv.list.length} מחלקים · סכום: <b class="r-big">${dv.sum}</b>${findBtn(dv.sum)}</div>`;

    // יסוד
    const ys = G.yesod(n);
    $('primeYesod').innerHTML = G.isPrimeNum(n)
      ? `<span class="sub">מספר ראשוני — היסוד הוא המספר עצמו: <b class="hl">${ys}</b></span>`
      : `<span class="math">${f.map(x => Array(x.k).fill(x.p).join(' <span class="plus">﬩</span> ')).join(' <span class="plus">﬩</span> ')} = <b class="r-big">${ys}</b></span>${findBtn(ys)}`;

    // מקור
    const mk = G.makor(n);
    if (!mk) {
      $('primeMakor').innerHTML = '<span class="sub">גורם ראשוני גדול מדי לחישוב המיקום.</span>';
    } else {
      const mapping = mk.map.map(x => `${x.p}→<b>${x.idx}</b>${sup(x.k)}`).join(' · ');
      $('primeMakor').innerHTML =
        `<div class="sub math-block">${mapping}</div>
         <span class="math">${mk.map.map(x => Array(x.k).fill(x.idx).join(' × ')).join(' × ')} = <b class="r-big">${mk.value}</b></span>${findBtn(mk.value)}`;
    }

    // יסוד + מקור
    if (mk && ys != null) {
      const t = ys + mk.value;
      $('primeYM').innerHTML = `<span class="math">${ys} <span class="plus">﬩</span> ${mk.value} = <b class="r-big">${t}</b></span>${findBtn(t)}`;
    } else $('primeYM').innerHTML = '<span class="sub">—</span>';
  }

  // ---- מספרים צורניים ----
  // תבניות שורות (ממורכזות, שפיץ באמצע) לכל צורה דו-ממדית — לפי ציורי הספר
  function figRows(type, n) {
    const up = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
    const dn = (a, b) => { const r = []; for (let i = a; i >= b; i--) r.push(i); return r; };
    switch (type) {
      case 'triangle': return up(1, n);
      case 'square':   return Array(n).fill(n);
      case 'inspire':  return n === 1 ? [1] : [...up(1, n - 1).map(i => 2 * i - 1), 2 * n - 1, ...dn(n - 1, 1).map(i => 2 * i - 1)];
      case 'yahalom':  return [...up(1, n), ...dn(n, 1)];
      case 'chava':    return [...dn(n, 1), ...up(2, n)];               // שעון-חול: דוקדוק משותף
      case 'brit':     return n === 1 ? [1] : [...dn(n - 1, 1), 1, ...up(1, n - 1)]; // + נקודה באמצע
      case 'chashmal': return [...up(1, n - 1), ...Array(n).fill(n)];   // משולש על מרובע
      case 'bayit':    return [...up(1, n), ...Array(n).fill(n)];       // גג רחב יותר
      case 'shabbat':  return [...up(n, 2 * n - 1), ...dn(2 * n - 2, n)]; // משושה ממורכז
      case 'magenDavid': {
        if (n === 1) return [1];
        return [...up(1, n - 1), ...dn(3 * n - 2, 2 * n - 1), ...up(2 * n, 3 * n - 2), ...dn(n - 1, 1)];
      }
      default: return null; // מבוקע/טטרהדרל — תלת-ממדיים
    }
  }

  // ציור SVG של צורה: נקודות בשורות ממורכזות
  function figSvg(type, n, highlightTotal) {
    const rows = figRows(type, n);
    if (!rows) return null;
    const total = rows.reduce((a, b) => a + b, 0);
    if (total > 1300) return { tooBig: true, total };
    const DX = 15, DY = 14, R = 4.6, PAD = 8;
    const maxW = Math.max(...rows);
    const w = maxW * DX + PAD * 2, h = rows.length * DY + PAD * 2;
    let dots = '';
    rows.forEach((len, ri) => {
      const y = PAD + ri * DY + DY / 2;
      const x0 = PAD + ((maxW - len) * DX) / 2 + DX / 2;
      for (let i = 0; i < len; i++) {
        dots += `<circle cx="${(x0 + i * DX).toFixed(1)}" cy="${y.toFixed(1)}" r="${R}" style="fill:var(--accent)"/>`;
      }
    });
    return { total, svg: `<svg viewBox="0 0 ${w} ${h}" width="${Math.min(w, 420)}" xmlns="http://www.w3.org/2000/svg" role="img">${dots}</svg>` };
  }

  function renderFigurate() {
    $('figValue').textContent = currentNum || 0;
    const idBox = $('figIdentify');
    idBox.innerHTML = '';
    let hits = [];
    if (currentNum) {
      hits = G.identifyFigurate(currentNum);
      if (hits.length) {
        // ציור הצורה של הערך עצמו — לא רק שם
        hits.forEach(h => {
          const wrap = el('div', 'fig-draw');
          const cap = `<div class="fig-cap"><b>${G.FIGURATE[h.type].he} ה-${h.index}</b> = ${currentNum}</div>`;
          const d = figSvg(h.type, h.index);
          wrap.innerHTML = cap + (d ? (d.tooBig ? `<span class="sub">(${d.total} נקודות — גדול מדי לציור)</span>` : d.svg)
                                    : '<span class="sub">(צורה תלת-ממדית)</span>');
          idBox.appendChild(wrap);
        });
      } else {
        idBox.appendChild(el('span', 'chip none', `${currentNum} אינו מספר צורני בסיסי`));
      }
    } else idBox.appendChild(el('span', 'chip none', '—'));

    // סנכרון המחולל לערך הנוכחי כשהוא צורני
    if (hits.length) {
      $('figType').value = hits[0].type;
      $('figN').value = hits[0].index;
    }
    renderFigGen();
  }

  function renderFigGen() {
    const type = $('figType').value;
    const n = Math.max(1, parseInt($('figN').value || '1', 10));
    const t = G.FIGURATE[type];
    const ofN = G.figurateOf(type, n);
    const series = G.figurateSeries(type, Math.max(n + 3, 10));
    const nth = G.figurateSeries(type, n)[n - 1];
    const list = series.map((x, i) => (i === n - 1) ? `<b>${x}</b>` : x).join(' ');
    $('figGen').innerHTML =
      `<div>ה${t.he} ה-<b>${n}</b> בסדרה = <b class="r-big">${nth}</b>` +
      (nth !== ofN ? ` &nbsp;·&nbsp; ה${t.he} <b>של ${n}</b> (כתיב עילי) = <b class="hl">${ofN}</b>` : '') + `</div>
      <div class="series-list">${list}</div>`;
    const d = figSvg(type, n);
    $('figDots').innerHTML = d ? (d.tooBig ? `<span class="sub">(${d.total} נקודות — גדול מדי לציור)</span>` : d.svg)
                               : `<span class="sub">צורה תלת-ממדית (${t.he}) — אין ציור שטוח</span>`;
  }

  // ---- סדרות ----
  function renderSeries() {
    const gs = G.goldenSection(currentNum || 0);
    $('goldenResult').innerHTML = currentNum
      ? `gs(${currentNum}) = ( עליון <b class="hl">${gs.upper}</b> , תחתון <b class="hl">${gs.lower}</b> )
         <div class="sub">היחס ${gs.lower}/${gs.upper} ≈ ${round(gs.lower/(gs.upper||1))} (φ≈1.618)</div>`
      : '<span class="sub">—</span>';
    const seq = currentNum ? G.additiveSeriesFor(currentNum, 20) : [];
    $('additiveResult').innerHTML = seq.length
      ? `<div class="series-list">${seq.map(x => x === currentNum ? `<b>${x}</b>` : x).join(' ')}</div>`
      : '<span class="sub">—</span>';
    renderDiff();
    $('fibResult').innerHTML = `<div class="series-list">${G.fibonacci(16).join(' ')}</div>`;
  }

  function renderDiff() {
    const nums = $('diffInput').value.split(/[,\s]+/).map(Number).filter(x => !isNaN(x));
    if (nums.length < 2) { $('diffResult').innerHTML = '<span class="sub">הזן לפחות שני מספרים.</span>'; return; }
    const tri = G.differenceTriangle(nums);
    const rows = tri.map(r => `<div class="r math">${r.join('  ')}</div>`).join('');
    const base = tri[tri.length - 1];
    $('diffResult').innerHTML = `<div class="dots">${rows}</div>
      <div class="eq-note">בסיס הסדרה: <b class="hl math">${base.join(', ')}</b></div>`;
  }

  // ---- חיפוש בתנ"ך ----
  let searchScope = 'words';
  function initSearch() {
    S.load().then(info => {
      $('searchStatus').textContent = `המאגר נטען: ${info.verses.toLocaleString('he')} פסוקים · ${info.words.toLocaleString('he')} מילים ייחודיות.`;
      runSearch();
    }).catch(() => { $('searchStatus').textContent = 'שגיאה בטעינת המאגר.'; });
  }
  function runSearch() {
    if (!S.ready) return;
    const value = parseInt($('searchValue').value || '0', 10);
    const method = $('searchMethod').value;
    const box = $('searchResults');
    box.innerHTML = '';
    if (!value) { box.innerHTML = '<span class="sub">הזן ערך.</span>'; return; }
    if (searchScope === 'words') {
      let ws = S.searchWords(value, method);
      // המילה/הביטוי שממנו חושב הערך — ראשונה ומודגשת (גם אם אינה בתנ״ך)
      const srcText = G.words(currentText).join(' ');
      const srcLetters = G.onlyLetters(currentText);
      const srcMatches = srcLetters && S.valueByMethod(srcText, method) === value;
      if (srcMatches) ws = ws.filter(w => w !== srcLetters);
      $('searchStatus').textContent = `${ws.length + (srcMatches ? 1 : 0)} מילים ${ws.length >= 400 ? '(מוצגות 400 ראשונות) ' : ''}ששוות ${value} בשיטת ${methodLabel(method)}:`;
      const wrap = el('div', ''); wrap.id = 'wordResults';
      if (srcMatches) {
        const c = el('span', 'res-word src', srcText);
        c.title = 'המילה שלך';
        c.onclick = () => showContext(srcText, c);
        wrap.appendChild(c);
      }
      ws.forEach(w => {
        const c = el('span', 'res-word', w);
        c.onclick = () => showContext(w, c);
        wrap.appendChild(c);
      });
      box.appendChild(wrap);
    } else if (searchScope === 'phrases') {
      const ps = S.searchPhrases(value, method);
      $('searchStatus').textContent = `${ps.length} צירופים ${ps.length >= 300 ? '(מוצגים 300 ראשונים) ' : ''}של 2–5 מילים עוקבות ששווים ${value} בשיטת ${methodLabel(method)}:`;
      const wrap = el('div', ''); wrap.id = 'wordResults';
      ps.forEach(pr => {
        const c = el('span', 'res-word', pr.p + (pr.count > 1 ? ` <small>×${pr.count}</small>` : ''));
        c.onclick = () => showContext(pr.p, c);
        wrap.appendChild(c);
      });
      box.appendChild(wrap);
    } else {
      const vs = S.searchVerses(value, method);
      $('searchStatus').textContent = `${vs.length} פסוקים ${vs.length >= 200 ? '(מוצגים 200 ראשונים) ' : ''}ששווים ${value} בשיטת ${methodLabel(method)}:`;
      vs.forEach(v => { box.appendChild(el('div', 'res-verse', `<div class="ref">${v.r}</div><div class="txt">${v.v || v.t}</div>`)); });
    }
  }

  // פאנל הקשר: כל ההיקרויות של מילה/צירוף, מנוקד, עם הדגשה
  function showContext(phrase, anchorEl) {
    // הסרת פאנל קודם
    const old = document.getElementById('contextPanel');
    if (old) {
      const samePhrase = old.dataset.phrase === phrase;
      old.remove();
      document.querySelectorAll('.res-word.open').forEach(x => x.classList.remove('open'));
      if (samePhrase) return; // לחיצה שנייה סוגרת
    }
    anchorEl.classList.add('open');
    const occ = S.occurrences(phrase);
    const panel = el('div', 'context-panel');
    panel.id = 'contextPanel';
    panel.dataset.phrase = phrase;
    const head = el('div', 'ctx-head',
      `<b>${phrase}</b> · ${G.hechrechi(phrase)} בהכרחי · ${occ.length} היקרויות${occ.length >= 100 ? ' (מוצגות 100)' : ''}
       <button class="chip ctx-calc">🧮 טען למחשבון</button>`);
    head.querySelector('.ctx-calc').onclick = () => { $('mainInput').value = phrase; refresh(); switchTab('values'); };
    panel.appendChild(head);
    occ.forEach(v => {
      panel.appendChild(el('div', 'res-verse',
        `<div class="ref">${v.r}</div><div class="txt">${S.highlight(v.v || v.t, phrase)}</div>`));
    });
    if (!occ.length) panel.appendChild(el('div', 'sub', 'לא נמצאו היקרויות.'));
    // מציבים את הפאנל מיד אחרי שורת הצ'יפים
    anchorEl.parentElement.after(panel);
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function methodLabel(m){return {hechrechi:'הכרחי',siduri:'סידורי',katan:'קטן',kidmi:'קדמי'}[m]||m;}

  // גישור מבחוץ (מכפתור הפירוט)
  window.GemUI = {
    searchFor(value, method) {
      $('searchValue').value = value;
      $('searchMethod').value = method;
      switchTab('search');
      if (!S.ready) initSearch(); else runSearch();
    },
    renderShareCard, shareText, shareUrl   // חשוף לבדיקה/שיתוף
  };

  // ---- טאבים ----
  function switchTab(name) {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach(t => t.hidden = (t.id !== 'tab-' + name));
    if (name === 'search') { if (!S.ready) initSearch(); else runSearch(); }
    // מעבר לטאב תוצאות עם ערך אמיתי = פעולה יזומה שהסתיימה. switchTab נקראת גם מהעוגן שב-URL
    // בטעינה, ולכן הבדיקה מושהית ל-_rateReady — שנדלק רק אחרי שהטעינה הראשונה הסתיימה.
    if (_rateReady && currentNum) maybeRatePrompt();
  }

  function round(x){ return Math.round(x*1000)/1000; }
  function plural(n, one, many){ return n === 1 ? one : n + ' ' + many; }
  // פורמט מספרים גדולים: מפרידי אלפים (גם למחרוזות BigInt מההכאה)
  function fmtNum(v){
    if (typeof v === 'string') return v.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return '—';                       // חלוקה באפס
      if (!Number.isInteger(v)) v = Math.round(v * 1000) / 1000;  // עיגול שברים (חילוק)
      if (Math.abs(v) >= 1000000) return v.toLocaleString('en-US');
    }
    return v;
  }

  // ---- הגדרות: ערכת צבעים + גודל טקסט ----
  // ═══ ערכות צבעים — השיטה של לשקוד: סגנון × בהירות, ו"אוטומטי" לפי השמש ═══
  // הערך השמור ב-gemTheme הוא צירוף אחד: auto|dark|light, neurim-auto|neurim-dark|neurim-light, contrast.
  // לניגודיות אין בהירות — שורת הבהירות מאפורת כשהיא נבחרת, והבהירות הקודמת נשמרת ב-gemThemeB
  // כדי לחזור אליה ביציאה. פונקציות השמש יושבות בסקריפט שב-<head> (window.__gemSun), כדי שהערכה
  // תוחל לפני הצביעה הראשונה ובלי הבהוב, ובלי לשכפל את אותו חישוב בשני מקומות.
  const SUN = window.__gemSun || {};
  const STYLES  = [{ id: 'plain', label: 'רגיל' }, { id: 'neurim', label: '🌈 צבעוני' }, { id: 'contrast', label: '⬛ ניגודיות' }];
  const BRIGHTS = [{ id: 'auto', label: '🌗 אוטומטי' }, { id: 'dark', label: '🌙 כהה' }, { id: 'light', label: '☀️ בהיר' }];
  const STORED_IDS = SUN.STORED || ['auto', 'dark', 'light', 'neurim-auto', 'neurim-dark', 'neurim-light', 'contrast'];
  const THEME_BG = SUN.BG || {};
  const SIZES = [{ v: 0.85, label: 'קטן' }, { v: 1, label: 'רגיל' }, { v: 1.18, label: 'גדול' }, { v: 1.4, label: 'ענק' }];

  // ההעדפה השמורה. התקנה חדשה (אין מפתח כלל) מקבלת "אוטומטי"; מי שכבר בחר נשאר איתו.
  function currentTheme() {
    const t = localStorage.getItem('gemTheme');
    return STORED_IDS.includes(t) ? t : (t ? 'dark' : 'auto');
  }
  // הערכה שמוצגת בפועל (אוטומטי → בהיר/כהה לפי השמש)
  // מצב מוטמע: לשקוד שלח ערכה מוכנה ב-?theme= — היא גוברת על הכול, והטיימר האוטומטי
  // לא יחליף אותה מתחת לידיים.
  const THEME_OVERRIDE = SUN.override || null;
  function shownTheme() {
    if (THEME_OVERRIDE) return THEME_OVERRIDE;
    const t = currentTheme();
    if (t !== 'auto' && t !== 'neurim-auto') return t;
    const day = SUN.isDay ? SUN.isDay() : true;
    return (t === 'neurim-auto' ? 'neurim-' : '') + (day ? 'light' : 'dark');
  }
  function themeIsAuto() { return !THEME_OVERRIDE && /^(neurim-)?auto$/.test(currentTheme()); }
  function themeParts(t) {
    t = t || 'dark';
    if (t === 'contrast') return { st: 'contrast', b: null };
    const m = /^neurim-(.+)$/.exec(t);
    return m ? { st: 'neurim', b: m[1] } : { st: 'plain', b: t };
  }
  function themeOf(st, b) { return st === 'contrast' ? 'contrast' : (st === 'neurim' ? 'neurim-' : '') + (b || 'auto'); }

  function currentScale() { const s = parseFloat(localStorage.getItem('gemScale')); return (s >= 0.7 && s <= 1.6) ? s : 1; }

  // מחיל את הערכה המוצגת על <html>. מסירה רק את מחלקות הערכה — median ו-embedded
  // חייבות לשרוד, אחרת באנר הדירוג וההתאמות של האפליקציה נופלים בשקט.
  let _thShown = SUN.shown || null;
  function applyTheme() {
    const shown = shownTheme();
    _thShown = shown;
    const h = document.documentElement;
    h.classList.remove('light', 'contrast', 'neurim-light', 'neurim-dark');
    if (shown !== 'dark') h.classList.add(shown);
    const mc = document.querySelector('meta[name=theme-color]');
    if (mc && THEME_BG[shown]) mc.content = THEME_BG[shown];
    syncSystemBars(shown);
    themeUiSync();
    themeAutoArm();
  }
  // אנדרואיד 15 כופה edge-to-edge, ולכן סרגל המצב שקוף ואייקוניו נצבעים לפי ערכת
  // הנושא הנייטיב — לא לפי מה שה-WebView מצייר. עד עכשיו האפליקציה הייתה תמיד כהה
  // וזה לא הורגש; משנעשה "אוטומטי" לברירת המחדל, ערכה בהירה ביום הייתה מקבלת
  // אייקונים לבנים על רקע קרם. מודיעים לנייטיב מה מוצג.
  // שימו לב להיפוך בשמות: ב-Capacitor הערך 'DARK' פירושו אייקונים בהירים (לרקע כהה).
  const DARK_THEMES = ['dark', 'neurim-dark', 'contrast'];
  function syncSystemBars(shown) {
    const SB = _capPlugin('SystemBars');
    if (!SB || !SB.setStyle) return;
    try { SB.setStyle({ style: DARK_THEMES.includes(shown) ? 'DARK' : 'LIGHT' }); } catch (_) { }
  }
  function setTheme(t) {
    const b = themeParts(t).b; if (b) localStorage.setItem('gemThemeB', b);
    localStorage.setItem('gemTheme', t);
    applyTheme();
  }
  function setThemeStyle(st) {
    const p = themeParts(currentTheme());
    // יציאה מניגודיות: חוזרים לבהירות שנבחרה לפניה, ואם אין — לאוטומטי
    setTheme(themeOf(st, p.b || localStorage.getItem('gemThemeB') || 'auto'));
  }
  function setThemeBright(b) {
    const p = themeParts(currentTheme());
    if (p.st === 'contrast') return;      // לניגודיות אין בהירות
    setTheme(themeOf(p.st, b));
  }
  function themeUiSync() {
    const p = themeParts(currentTheme());
    document.querySelectorAll('#themeStyleRow .mode-btn').forEach(b => b.classList.toggle('active', b.dataset.id === p.st));
    document.querySelectorAll('#themeBrightRow .mode-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.id === p.b);
      b.disabled = p.st === 'contrast';
    });
  }
  // מחליף בזריחה ובשקיעה בלי רענון: טיימר עד הקרוב מביניהם, ובדיקה נוספת בכל חזרה
  // לאפליקציה (טיימר נרדם יחד עם הטלפון).
  let _thTimer = null;
  function themeAutoArm() {
    clearTimeout(_thTimer); _thTimer = null;
    if (!themeIsAuto() || !SUN.sunToday) return;
    const s = SUN.sunToday(), n = Date.now() / 1000;
    let next = n < s.rise ? s.rise : n < s.set ? s.set : null;
    if (next == null) { const m = new Date(); next = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 1).getTime() / 1000 + 5; }
    _thTimer = setTimeout(themeAutoTick, Math.min(Math.max(1000, (next - n) * 1000 + 1000), 6 * 3600000));
  }
  function themeAutoTick() {
    if (themeIsAuto() && shownTheme() !== _thShown) applyTheme();
    else themeAutoArm();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) themeAutoTick(); });
  addEventListener('pageshow', themeAutoTick);
  addEventListener('focus', themeAutoTick);
  function setScale(v) {
    document.documentElement.style.fontSize = (16 * v) + 'px';
    localStorage.setItem('gemScale', String(v));
    document.querySelectorAll('#sizeRow .size-opt').forEach(b => b.classList.toggle('active', parseFloat(b.dataset.v) === v));
  }

  function buildSettings() {
    const stRow = $('themeStyleRow');
    if (stRow && !stRow.children.length) {
      STYLES.forEach(t => {
        const b = el('button', 'mode-btn');
        b.type = 'button'; b.dataset.id = t.id; b.textContent = t.label;
        b.onclick = () => setThemeStyle(t.id);
        stRow.appendChild(b);
      });
    }
    const brRow = $('themeBrightRow');
    if (brRow && !brRow.children.length) {
      BRIGHTS.forEach(t => {
        const b = el('button', 'mode-btn');
        b.type = 'button'; b.dataset.id = t.id; b.textContent = t.label;
        b.onclick = () => setThemeBright(t.id);
        brRow.appendChild(b);
      });
    }
    const row = $('sizeRow');
    if (row && !row.children.length) {
      SIZES.forEach(s => {
        const b = el('button', 'size-opt');
        b.type = 'button'; b.dataset.v = s.v;
        b.innerHTML = `<span class="a" style="font-size:${Math.round(16 * s.v)}px">א</span><span class="lbl">${s.label}</span>`;
        b.onclick = () => setScale(s.v);
        row.appendChild(b);
      });
    }
    // סימון הבחירה הנוכחית
    themeUiSync();
    document.querySelectorAll('#sizeRow .size-opt').forEach(b => b.classList.toggle('active', parseFloat(b.dataset.v) === currentScale()));
  }

  // מספר ה-build לצד גרסת התוכן — לאבחון תקלות. נקרא מ-sw.js במקום מקבוע נפרד, כדי
  // שיהיה מקור-אמת יחיד: sw.js ממילא מועלה בכל פריסה, ולכן המספר לא יכול להישאר מאחור
  // ולשקר. עובד גם ב-APK (sw.js צרוב בתוכו) ובאופליין (הקובץ בקאש).
  function showBuild() {
    const el = $('clBuild'); if (!el) return;
    fetch('sw.js', { cache: 'no-cache' })
      .then(r => r.text())
      .then(t => { const m = t.match(/gematria-v(\d+)/); if (m) el.textContent = '· גרסת בנייה ' + m[1]; })
      .catch(() => {});
  }


  // ---- עדכון האפליקציה מהאתר (live update) -------------------------------------
  // באפליקציית האנדרואיד האתר ארוז בפנים (כדי לעבוד בלי אינטרנט), ולכן פריסה לאתר לא הגיעה
  // אליה בלי גרסה חדשה בגוגל פליי. עכשיו: בכל פתיחה עם רשת בודקים את app-update/latest.json
  // באתר; אם יש בנייה חדשה יותר — מורידים ברקע חבילה (zip של www כפי שהוא נארז לאפליקציה,
  // כולל ההתאמות שלה) ומחילים בפעם הבאה שהאפליקציה יוצאת לרקע או נפתחת. בלי רשת — כלום.
  // רשת ביטחון: notifyAppReady נקרא רק בסוף init מוצלח; אם חבילה חדשה לא מגיעה לשם תוך 10 שנ',
  // הרכיב חוזר לבד לחבילה הקודמת שעבדה, ובנייה שנכשלה לא מורדת שוב (gemUpdTried).
  // מדיניות Play מתירה עדכון קוד שרץ ב-webview (Device and Network Abuse, נבדק 20.12.2026).
  const UPDATE_MANIFEST = 'https://gematria.lishkod.app/app-update/latest.json';
  const UPDATE_TRIED_KEY = 'gemUpdTried';
  function appUpdaterReady() {
    const U = inGematriaApp() && _capPlugin('CapacitorUpdater');
    if (!U) return;
    try { U.notifyAppReady(); } catch (_) {}
    setTimeout(() => { checkAppUpdate(U).catch(() => {}); }, 4000);   // לא מעכבים את הפתיחה
  }
  async function checkAppUpdate(U) {
    if (navigator.onLine === false) return;
    const localBuild = await fetch('sw.js', { cache: 'no-cache' }).then(r => r.text())
      .then(t => +((t.match(/gematria-v(\d+)/) || [])[1] || 0));
    // הבנייה שניסינו רצה עכשיו בהצלחה (הגענו לכאן מסוף init) → הניסיון הצליח, מוחקים את הסימון.
    // חשוב: אחרת עדכון מגוגל פליי שמחזיר לתוכן מובנה ישן יותר היה נחסם מלהוריד אותה שוב.
    if (localStorage.getItem(UPDATE_TRIED_KEY) === String(localBuild)) localStorage.removeItem(UPDATE_TRIED_KEY);
    const m = await fetch(UPDATE_MANIFEST, { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
    if (!m || !(+m.build > localBuild) || !m.url || !m.checksum) return;
    const ver = String(m.build);
    // כבר ניסינו להחיל את הבנייה הזו ועדיין רצים על ישנה יותר → היא נכשלה וחזרנו אחורה.
    // (הרכיב מוחק חבילה שנכשלה, ולכן list() לא זוכר אותה — אחרת היינו מורידים אותה שוב בכל פתיחה.)
    // ננסה שוב רק כשתפורסם בנייה חדשה יותר.
    if (localStorage.getItem(UPDATE_TRIED_KEY) === ver) return;
    const { bundles = [] } = await U.list();
    let b = bundles.find(x => x.version === ver && (x.status === 'success' || x.status === 'pending'));
    if (!b) b = await U.download({ url: m.url, version: ver, checksum: m.checksum });
    localStorage.setItem(UPDATE_TRIED_KEY, ver);
    await U.next({ id: b.id });                                    // תוחל ביציאה לרקע / בפתיחה הבאה
  }

  // ---- שיתוף — לפי הטאב הפעיל, עם קישור שטוען את אותו ערך ----------------------
  // הקישור מצביע תמיד לאתר הציבורי (ב-APK/median ה-origin אינו gematria.lishkod.app).
  const SHARE_BASE = 'https://gematria.lishkod.app/';
  function activeTabName() { const b = document.querySelector('.tabs button.active'); return b ? b.dataset.tab : 'values'; }

  // המרת ערך מרשימת הרב (HTML) לטקסט וואטסאפ: <b>→*, וניקוי הערות-עבודה ???…???.
  // הרווחים מוצאים אל מחוץ לכוכביות כי וואטסאפ לא מדגיש כשיש רווח צמוד לכוכבית.
  function htmlToWA(html) {
    return String(html)
      .replace(/<b>(\s*)([\s\S]*?)(\s*)<\/b>/gi, (m, a, core, b) => core.trim() ? a + '*' + core.trim() + '*' + b : a + b)
      .replace(/<[^>]+>/g, '')
      .replace(/\s*\?{2,}[^?]*\?{2,}\s*/g, ' ')      // ניקוי אוטומטי של הערות-עבודה (רשת ביטחון חלקית)
      .replace(/\s+/g, ' ').trim();
  }
  function ravListText(n) {
    const e = (VALUES_LIST && VALUES_LIST[n]) || [];
    return e.map(x => '• ' + htmlToWA(x)).filter(s => s.length > 2).join('\n');
  }

  function shareText() {
    const tab = activeTabName(), w = currentText.trim();
    if (!w && !currentNum) return '';
    const hasLetters = !!G.onlyLetters(w);
    // טאב הערכים + יש אותיות (מילה בודדת או ביטוי־מילים כמו "דוד ﬩ הלל") → ערך הכרחי + רשימת הרב.
    if (tab === 'values' && hasLetters) {
      const total = methodValue(G.hechrechi);
      const rav = Number.isInteger(total) ? ravListText(total) : '';       // רשימת הערכים של הרב, אם יש
      if (rav) return `✦ ${w} = ${fmtNum(total)}\n\n${rav}`;
      return `${w} — הכרחי ${fmtNum(total)}, סידורי ${fmtNum(methodValue(G.siduri))}, קטן ${fmtNum(methodValue(G.katan))}, מילוי ${fmtNum(methodValue(t => G.milui(t, miluiOpts)))}`;
    }
    if (currentExpr) return `${w} = ${fmtNum(currentResult)}`;              // ביטוי מספרי (בלי אותיות)
    if (tab === 'primes' && Number.isInteger(currentNum) && currentNum >= 2) {
      const f = G.factorize(currentNum);
      return `${currentNum} = ${f.map(x => x.p + (x.k > 1 ? '^' + x.k : '')).join(' × ')}`;
    }
    return hasLetters ? `${w} = ${currentNum}` : (w || String(currentNum));   // שאר הטאבים: ערך + קישור
  }

  // קישור קצר ונקי: הערך מקודד ל-base64url (ASCII בלבד, בלי %D7) — כי מנגנון השיתוף
  // מקדד אותיות עבריות בכתובת ל-%D7, ו-base64url שורד כל מסלול שיתוף ונפתח על אותו ערך.
  function b64uEnc(s) {
    let bin = ''; new TextEncoder().encode(s).forEach(b => bin += String.fromCharCode(b));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64uDec(b) {
    b = b.replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
    const bin = atob(b), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(u8);
  }
  function shareUrl() {
    const tab = activeTabName(), qs = [];
    if (currentText.trim()) qs.push('g=' + b64uEnc(currentText.trim()));
    if (tab === 'search') qs.push('s=' + searchScope);
    return SHARE_BASE + (qs.length ? '?' + qs.join('&') : '') + '#' + tab;
  }

  function shareToast(msg) {
    let t = $('shareToast');
    if (!t) { t = el('div'); t.id = 'shareToast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
  }

  // dataURL → File, סינכרוני (שומר על user-activation לקריאת navigator.share ב-iOS)
  function dataURLtoFile(dataURL, name) {
    const [head, b64] = dataURL.split(',');
    const mime = (head.match(/:(.*?);/) || [])[1] || 'image/png';
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], name, { type: mime });
  }

  async function shareCurrent() {
    const text = shareText(), url = shareUrl();
    // הקישור משולב בתוך הטקסט (לא בשדה url הנפרד) — שדה url של Web Share מנורמל תמיד ל-%D7,
    // ואילו טקסט חופשי משמר את האותיות העבריות קריאות (וואטסאפ מזהה ומקשר את ה-URL בתוכו).
    const payload = text ? `${text}\n\n${url}` : url;
    let file = null;
    try { const cv = await renderShareCard(); file = dataURLtoFile(cv.toDataURL('image/png'), 'gematria.png'); } catch (_) {}
    // 1) שיתוף עם תמונה (נייד/median)
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: payload, title: 'מחשבון גימטריא' }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    // 2) שיתוף טקסט+קישור בלבד
    if (navigator.share) {
      try { await navigator.share({ title: 'מחשבון גימטריא', text: payload }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    // 3) גיבוי (דסקטופ): הורדת התמונה + העתקת הטקסט+קישור
    if (file) {
      try { const a = el('a'); a.href = URL.createObjectURL(file); a.download = 'gematria.png';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch (_) {}
    }
    const sh = $('shareBtn'); if (sh) { sh.classList.add('done'); setTimeout(() => sh.classList.remove('done'), 1200); }
    try { await navigator.clipboard.writeText(payload); shareToast(file ? 'התמונה ירדה · הטקסט הועתק ✓' : 'הועתק ✓'); }
    catch (_) { shareToast(file ? 'התמונה ירדה' : ('הקישור: ' + url)); }
  }

  // ---- כרטיס שיתוף מעוצב (canvas → PNG) --------------------------------------
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // מקטין גופן עד שהטקסט נכנס לרוחב
  function fitFont(ctx, text, weight, family, size, maxW) {
    do { ctx.font = `${weight} ${size}px ${family}`; if (ctx.measureText(text).width <= maxW) break; size -= 4; } while (size > 20);
    return size;
  }

  async function renderShareCard() {
    const cs = getComputedStyle(document.documentElement);
    const col = (n, d) => (cs.getPropertyValue(n).trim() || d);
    const C = {
      bg: col('--bg', '#0d0b07'), card: col('--card', '#1f1a11'), accent: col('--accent', '#e3bd57'),
      ink: col('--text', '#fbf7ee'), muted: col('--muted', '#d2c6a6'), line: col('--border', '#f5e6c026'),
      tanakh: (cs.getPropertyValue('--font-tanakh').trim() || "'Keter YG'"), UI: "'Assistant'",
    };
    try { await Promise.all([document.fonts.load(`700 120px ${C.tanakh}`), document.fonts.load(`800 48px ${C.UI}`)]); await document.fonts.ready; } catch (_) {}

    const tab = activeTabName(), w = currentText.trim(), hasWord = !!G.onlyLetters(w);
    // כרטיס ערכי-המילה = מקיף: המילה + כל שיטות הגימטריא (כולל ביטוי־מילים כמו "דוד ﬩ הלל",
    // שכל שיטה מחושבת עליו). שאר הטאבים = כרטיס מרוכז 1080².
    const full = (tab === 'values' && hasWord);
    const S = 1080, H = full ? 1350 : 1080, pad = 64, cx = S / 2, maxW = S - 2 * pad - 90;
    const cv = document.createElement('canvas'); cv.width = S; cv.height = H;
    const ctx = cv.getContext('2d');

    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, S, H);
    roundRectPath(ctx, pad, pad, S - 2 * pad, H - 2 * pad, 44);
    ctx.fillStyle = C.card; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.direction = 'rtl'; ctx.textBaseline = 'alphabetic';

    ctx.fillStyle = C.accent; ctx.font = `800 40px ${C.UI}`;
    ctx.fillText('מחשבון גימטריא ✦', cx, pad + 96);
    ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(pad + 60, pad + 132); ctx.lineTo(S - pad - 60, pad + 132); ctx.stroke();

    const big = (t, y, colr, fam, wght, size) => { fitFont(ctx, t, wght, fam, size, maxW); ctx.fillStyle = colr; ctx.fillText(t, cx, y); };

    if (full) {
      drawFullValues(ctx, cx, pad, S, C);
    } else if (tab === 'figurate' && Number.isInteger(currentNum) && currentNum >= 1) {
      drawFigCard(ctx, cx, pad, S, C.accent, C.ink, C.muted, C.line, C.tanakh, C.UI, maxW);
    } else if (currentExpr) {
      big(w, 430, C.ink, C.tanakh, 700, 108);
      ctx.fillStyle = C.muted; ctx.font = `600 40px ${C.UI}`; ctx.fillText('תוצאה', cx, 560);
      big(fmtNum(currentResult) + '', 700, C.accent, C.UI, 800, 168);
    } else if (tab === 'primes' && Number.isInteger(currentNum) && currentNum >= 2) {
      const f = G.factorize(currentNum);
      const fac = f.map(x => x.p + (x.k > 1 ? '^' + x.k : '')).join(' × ');
      if (hasWord) {                                          // מילה: המילה בראש, ואז הערך ופירוקו
        big(w, 370, C.ink, C.tanakh, 700, 120);
        ctx.fillStyle = C.muted; ctx.font = `600 36px ${C.UI}`; ctx.fillText('ערך', cx, 495);
        big(String(currentNum), 620, C.accent, C.UI, 800, 140);
        ctx.fillStyle = C.muted; ctx.font = `600 36px ${C.UI}`; ctx.fillText('פירוק לגורמים ראשוניים', cx, 745);
        ctx.direction = 'ltr'; big(fac, 850, C.ink, C.UI, 700, 96); ctx.direction = 'rtl';
      } else {
        big(String(currentNum), 460, C.ink, C.tanakh, 700, 150);
        ctx.fillStyle = C.muted; ctx.font = `600 40px ${C.UI}`; ctx.fillText('פירוק לגורמים ראשוניים', cx, 590);
        ctx.direction = 'ltr'; big(fac, 700, C.accent, C.UI, 800, 120); ctx.direction = 'rtl';
      }
    } else {
      big(w || String(currentNum), 480, C.ink, C.tanakh, 700, 130);
      big(String(currentNum), 700, C.accent, C.UI, 800, 190);
    }

    ctx.fillStyle = C.accent; ctx.font = `700 34px ${C.UI}`; ctx.direction = 'ltr'; ctx.textAlign = 'center';
    ctx.fillText('gematria.lishkod.app', cx, H - pad - 54);
    ctx.direction = 'rtl';
    return cv;
  }

  // כרטיס ערכי-מילה מקיף: המילה, ההכרחי, ואז כל השיטות בשתי עמודות.
  const SHARE_SHORT = { 'מילוי (שמי)': 'מילוי',
    'קטן מספרי אחרון': 'קטן אחרון', 'מספר אותיות': 'אותיות', 'מספר מילים': 'מילים' };
  function drawFullValues(ctx, cx, pad, S, C) {
    const w = currentText.trim(), maxW = S - 2 * pad - 90;
    const total = String(fmtNum(methodValue(G.hechrechi)));           // אם ביטוי — ההכרחי מחושב על הביטוי
    fitFont(ctx, w, 700, C.tanakh, 130, maxW); ctx.fillStyle = C.ink; ctx.fillText(w, cx, pad + 268);
    fitFont(ctx, total, 800, C.UI, 130, maxW); ctx.fillStyle = C.accent; ctx.fillText(total, cx, pad + 440);
    ctx.fillStyle = C.muted; ctx.font = `600 34px ${C.UI}`; ctx.fillText('ערך הכרחי', cx, pad + 490);
    ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(pad + 60, pad + 540); ctx.lineTo(S - pad - 60, pad + 540); ctx.stroke();

    const items = METHODS.filter(m => m.key !== 'hechrechi').map(m => ({ name: SHARE_SHORT[m.name] || m.name, v: methodValue(m.fn, m.count) }));
    const half = Math.ceil(items.length / 2), y0 = pad + 616, step = 64;
    const innerL = pad + 60, innerR = S - pad - 60;
    const geo = [{ nameX: innerR, valX: cx + 24 }, { nameX: cx - 24, valX: innerL }];   // ימין, שמאל
    items.forEach((it, i) => {
      const g = geo[i < half ? 0 : 1], y = y0 + (i % half) * step;
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      fitFont(ctx, it.name, 600, C.UI, 33, 220); ctx.fillStyle = C.ink; ctx.fillText(it.name, g.nameX, y);
      ctx.direction = 'ltr'; ctx.textAlign = 'left';
      fitFont(ctx, String(fmtNum(it.v)), 700, C.UI, 33, 150); ctx.fillStyle = C.accent; ctx.fillText(String(fmtNum(it.v)), g.valX, y);
    });
    ctx.direction = 'rtl'; ctx.textAlign = 'center';
  }

  // כרטיס לטאב הצורניים — מצייר את הצורה עצמה בנקודות
  function drawFigCard(ctx, cx, pad, S, accent, ink, muted, line, tanakh, UI, maxW) {
    const n = currentNum;
    const hits = G.identifyFigurate(n);
    ctx.fillStyle = ink; ctx.font = `700 120px ${tanakh}`; ctx.fillText(String(n), cx, pad + 260);
    if (!hits.length) {
      ctx.fillStyle = muted; ctx.font = `600 40px ${UI}`; ctx.fillText('אינו מספר צורני', cx, pad + 340); return;
    }
    const h = hits[0], rows = figRows(h.type, h.index);
    ctx.fillStyle = muted; ctx.font = `600 42px ${UI}`;
    ctx.fillText(`${G.FIGURATE[h.type].he} ה-${h.index}`, cx, pad + 340);
    if (!rows) return;
    // ציור נקודות ממורכזות
    const areaY = pad + 400, areaH = S - pad - 140 - areaY, maxCols = Math.max(...rows);
    const gap = Math.min(46, Math.floor((maxW) / (maxCols + 1)), Math.floor(areaH / (rows.length + 1)));
    const r = Math.max(5, Math.floor(gap * 0.32));
    const totalH = (rows.length - 1) * gap;
    let y = areaY + (areaH - totalH) / 2;
    ctx.fillStyle = accent;
    rows.forEach(cols => {
      const rowW = (cols - 1) * gap, x0 = cx - rowW / 2;
      for (let i = 0; i < cols; i++) { ctx.beginPath(); ctx.arc(x0 + i * gap, y, r, 0, 7); ctx.fill(); }
      y += gap;
    });
  }

  function openSettings() { buildSettings(); $('settingsOverlay').hidden = false; }
  function closeSettings() { $('settingsOverlay').hidden = true; }

  // ---- באנר "מה חדש" (בשיטת לִשְׁקֹד) ------------------------------------------
  // כרטיס תחתון לא-חוסם, פעם אחת לכל גרסה. מספר הגרסה חי ב-.cl-latest של היסטוריית
  // הגרסאות — כך שהבאנר עולה רק כשבאמת נוסף תוכן חדש (ולא בכל פריסת תיקונים).
  // למשתמש חדש לא מציגים כלום (אין מה להשלים) — רק רושמים בשקט את גרסתו.
  const WN_KEY = 'gemWnVer';
  function _wnCurrentVer() {
    try { const el = document.querySelector('.changelog .cl-latest');
      const m = el && (el.textContent || '').match(/גרסה\s+([\d.]+)/); return m ? m[1] : ''; }
    catch (_) { return ''; }
  }
  // מפתח בר-השוואה: "1.0.31" → "00001.00000.00031"
  const _wnKeyOf = v => String(v).split('.').map(n => String(n).padStart(5, '0')).join('.');

  // זיהוי משתמש חוזר שאין לו עדיין גרסה שמורה (כלומר: היה כאן לפני שהמנגנון הזה הופעל).
  // בלעדיו הוא היה נחשב "חדש" ומפספס את הבאדנר על הגרסה הראשונה שבה המנגנון עלה.
  // שני סימנים: (1) מפתח הגדרות קיים; (2) הדף כבר נשלט ע"י service worker — מה שקורה רק
  // בביקור חוזר (בביקור ראשון ה-SW עוד מתקין בזמן ש-initWhatsNew רץ).
  const WN_LEGACY_KEYS = ['gemTheme', 'gemScale', 'gemFont', 'gemInstallDismissed'];
  function _wnReturningUser() {
    // הסקריפט שב-head כותב gemTheme בטעינה הראשונה (זריעת ברירת המחדל של הערכה),
    // ולכן אסור לגזור מכאן מחדש — הוא מוסר את המסקנה שחישב לפני אותה כתיבה.
    if (typeof SUN.veteran === 'boolean') return SUN.veteran;
    try {
      if (WN_LEGACY_KEYS.some(k => localStorage.getItem(k) !== null)) return true;
      if (navigator.serviceWorker && navigator.serviceWorker.controller) return true;
      return false;
    } catch (_) { return false; }
  }

  function wnOpenHistory() {
    try {
      openSettings();
      setTimeout(() => {
        const d = document.querySelector('#settingsOverlay .changelog');
        if (!d) return;
        d.open = true;
        (d.querySelector('summary') || d).scrollIntoView({ block: 'center', behavior: 'auto' });
      }, 140);
    } catch (_) {}
  }

  // ══════════════════════════════════════════════════
  // ניתוב קישורים ללשקוד
  // ══════════════════════════════════════════════════
  // שלושה מצבים, ולכל אחד יעד אחר:
  //
  //   1. דפדפן רגיל (לא האפליקציה) → לשונית חדשה. שום דבר מיוחד.
  //   2. האפליקציה, ולשקוד **מותקנת** במכשיר → משחררים את הקישור למערכת ההפעלה.
  //      אפליקציית לשקוד (app.lishkod.twa) היא TWA מאומתת על הדומיין lishkod.app, ולכן
  //      אנדרואיד מנתב את הקישור ישירות אליה. המשתמש פשוט נמצא בלשקוד — בלי מעטפת,
  //      בלי כפתור חזרה, בלי כלום. זה בדיוק מה שדוד ביקש למי שיש לו את שתי האפליקציות.
  //   3. האפליקציה, ולשקוד **אינה מותקנת** → ניווט ברמה העליונה באותו WebView
  //      (capacitor.config.json → server.allowNavigation). מרגיש "בתוך האפליקציה",
  //      וכפתור החזור של אנדרואיד מחזיר לגימטריא.
  //      במצב הזה לשקוד מזהה אותנו לפי GematriaNative שב-User-Agent ומציגה בעצמה את
  //      באנר ההתקנה — הקוד שלנו כבר לא רץ בדף שלה ואינו יכול להזריק לשם כלום.
  //
  // הבדיקה "מותקנת?" חייבת את הצהרת <queries> במניפסט (אנדרואיד 11+), אחרת היא
  // תמיד תחזיר "לא מותקנת" והכול ייפול בשקט למצב 3 — שהוא עדיין תקין, רק פחות נעים.
  const LISHKOD_PKG = 'app.lishkod.twa';
  let _lishkodInstalled = null;          // null = עוד לא נבדק

  function _capPlugin(name) {
    try { return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null; }
    catch (_) { return null; }
  }
  function inGematriaApp() {
    try { return /GematriaNative/.test(navigator.userAgent); } catch (_) { return false; }
  }

  // נבדק פעם אחת בטעינה ונשמר, כדי שהלחיצה עצמה תהיה מיידית ולא תמתין לגשר הנייטיב.
  async function checkLishkodInstalled() {
    if (!inGematriaApp()) { _lishkodInstalled = false; return false; }
    const L = _capPlugin('AppLauncher');
    if (!L || !L.canOpenUrl) { _lishkodInstalled = false; return false; }
    try {
      const r = await L.canOpenUrl({ url: LISHKOD_PKG });
      _lishkodInstalled = !!(r && r.value);
    } catch (_) { _lishkodInstalled = false; }
    return _lishkodInstalled;
  }

  // כל קישור ללשקוד באפליקציה עובר דרך כאן.
  function openLishkod(url) {
    const target = url || 'https://lishkod.app/';
    if (!inGematriaApp()) {
      try { window.open(target, '_blank', 'noopener'); } catch (_) { location.href = target; }
      return;
    }
    if (_lishkodInstalled) {
      // מצב 2: מוסרים למערכת ההפעלה; היא תפתח את אפליקציית לשקוד.
      const L = _capPlugin('AppLauncher');
      if (L && L.openUrl) { L.openUrl({ url: target }).catch(() => { location.href = target; }); return; }
    }
    location.href = target;   // מצב 3: ניווט ברמה העליונה באותו WebView
  }
  window.openLishkod = openLishkod;   // נגיש גם לקישורי מראי המקומות שייבנו בהמשך

  // ══════════════════════════════════════════════════
  // באנר דירוג בחנות — אותם כללים כמו בלשקוד
  // ══════════════════════════════════════════════════
  // גוגל אוסרת לבקש דירוג *חיובי*, להציע תמורה, או לסנן משתמשים לא מרוצים הצידה —
  // ולכן הנוסח ניטרלי לגמרי והכפתור מוביל ישר לדף בחנות.
  //
  // שלושה שערים, בדיוק כמו בלשקוד:
  //   1. רק מי שהתקין מהחנות (האפליקציה הארוזה) — בדפדפן אין מה לדרג.
  //   2. ותק: לפחות 3 ימים *שונים* שבהם האפליקציה נפתחה. להתקנה טרייה אין עדיין מה לדרג.
  //   3. תדירות: שתי בקשות לכל היותר, בהפרש של חודש. לחיצה על "לדירוג" = לא לשאול שוב לעולם.
  // ונקודת ההפעלה: אחרי פעולה *יזומה* שהסתיימה (פתיחת פירוט שיטה / חיפוש בתנ״ך שהחזיר תוצאות),
  // אף פעם לא בטעינה, פעם אחת למושב, ורק כשהמסך פנוי.
  let _rateReady = false;
  const RATE_KEY = 'gemRate', RATE_DAYS_KEY = 'gemDays';
  const RATE_URL = 'https://play.google.com/store/apps/details?id=app.lishkod.gematria';
  let _rateShownThisSession = false;

  function _rateState() {
    try { return JSON.parse(localStorage.getItem(RATE_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function _rateSave(o) { try { localStorage.setItem(RATE_KEY, JSON.stringify(o)); } catch (_) {} }

  // ימים שונים שבהם האפליקציה הארוזה נפתחה. מקומי בלבד — זו היכרות המכשיר עם האפליקציה,
  // לא עובדה על המשתמש, ולא נשלחת לשום מקום.
  function _rateDaysUsed() {
    try {
      if (!_rateIsApp()) return 0;
      const d = new Date();
      const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      let a = []; try { a = JSON.parse(localStorage.getItem(RATE_DAYS_KEY) || '[]') || []; } catch (_) { a = []; }
      if (!a.includes(today)) { a.push(today); if (a.length > 10) a = a.slice(-10); localStorage.setItem(RATE_DAYS_KEY, JSON.stringify(a)); }
      return a.length;
    } catch (_) { return 0; }
  }

  // האפליקציה הארוזה: sync-www.js מטביע class="median" על <html> בבנייה, וכך גם עטיפת Median/GoNative.
  // ‏embedded = מוטמעת בתוך אוצריא/לשקוד — שם לא מציגים כלום.
  function _rateIsApp() {
    const h = document.documentElement;
    return h.classList.contains('median') && !h.classList.contains('embedded');
  }

  function rateEligible() {
    if (!_rateIsApp()) return false;
    const p = _rateState();
    if (p.rDone || (p.rNo || 0) >= 2) return false;
    if (p.rTs && Date.now() - p.rTs < 30 * 86400000) return false;   // בקשה שנייה ואחרונה, חודש אחרי
    return _rateDaysUsed() >= 3;
  }

  // נקודת הכניסה היחידה. נקראת אחרי פעולה שהסתיימה, אף פעם לא בטעינה.
  function maybeRatePrompt(delay) {
    if (_rateShownThisSession) return;
    try {
      if (!rateEligible()) return;
      // נכנעים לכל מה שכבר על המסך
      const ov = $('settingsOverlay');
      if (ov && !ov.hidden && getComputedStyle(ov).display !== 'none') return;
      if (document.getElementById('whatsnew-banner')) return;     // "מה חדש" מנצח — הוא זה שמספר על החנות
      if (document.getElementById('rate-banner')) return;
      const ib = $('installBanner');
      if (ib && !ib.hidden) return;
      _rateShownThisSession = true;
      setTimeout(() => { try { showRatePrompt(); } catch (_) {} }, delay || 1200);
    } catch (_) {}
  }

  function showRatePrompt() {
    if (document.getElementById('rate-banner')) return;
    const p = _rateState(); p.rTs = Date.now(); _rateSave(p);

    const wrap = el('div'); wrap.id = 'rate-banner';
    const card = el('div', 'rb-card');
    const txt = el('div', 'rb-txt');
    const t = el('span', 'rb-title'); t.textContent = 'נהנים מהמחשבון?';
    const sub = el('span', 'rb-sub'); sub.textContent = 'דירוג בחנות עוזר לאחרים למצוא את האפליקציה.';
    txt.appendChild(t); txt.appendChild(sub);
    const actions = el('div', 'rb-actions');
    const go = el('button', 'rb-go'); go.textContent = 'לדירוג';
    const no = el('button', 'rb-no'); no.textContent = 'לא עכשיו';
    actions.appendChild(go); actions.appendChild(no);
    card.appendChild(txt); card.appendChild(actions);
    wrap.appendChild(card);
    document.body.appendChild(wrap);

    const close = () => {
      wrap.classList.add('rb-out');
      setTimeout(() => { if (wrap.parentNode) wrap.remove(); }, 320);
    };
    no.onclick = () => { const q = _rateState(); q.rNo = (q.rNo || 0) + 1; _rateSave(q); close(); };
    go.onclick = () => {
      const q = _rateState(); q.rDone = true; _rateSave(q);   // נשאל ופעל → לא לשאול שוב
      try { window.open(RATE_URL, '_blank', 'noopener'); } catch (_) { location.href = RATE_URL; }
      close();
    };
  }

  // כל <a> שמצביע ללשקוד עובר לניתוב שלמעלה. באפליקציה גם מחזירים את הלוגו להצגה:
  // הוא הוסתר כי קישור לאתר חיצוני אינו במקומו באפליקציה — אבל עכשיו הוא השער ללשקוד.
  function initLishkodLinks() {
    try {
      document.querySelectorAll('a[href^="https://lishkod.app"]').forEach(a => {
        a.addEventListener('click', e => { e.preventDefault(); openLishkod(a.href); });
      });
      if (inGematriaApp()) {
        const logo = document.getElementById('backLishkod');
        if (logo) logo.style.display = 'flex';
      }
    } catch (_) {}
  }

  function initWhatsNew() {
    try {
      const cur = _wnCurrentVer(); if (!cur) return;
      const seen = localStorage.getItem(WN_KEY) || '';
      // משתמש חדש לגמרי → רישום שקט, אין מה להשלים. משתמש חוזר בלי גרסה שמורה → כן מציגים.
      if (!seen && !_wnReturningUser()) { localStorage.setItem(WN_KEY, cur); return; }
      if (seen && _wnKeyOf(seen) >= _wnKeyOf(cur)) return;             // כבר מעודכן
      // הצצה = פריטי הגרסה החדשה ביותר (הרשימה המלאה במרחק לחיצה)
      const ver = document.querySelector('.changelog .cl-ver');
      const items = ver ? [...ver.querySelectorAll('.cl-list li')].filter(li => (li.textContent || '').trim()) : [];
      if (!items.length) { localStorage.setItem(WN_KEY, cur); return; }
      setTimeout(() => { if (!document.getElementById('whatsnew-banner')) _wnBuild(items, cur); }, 1200);
    } catch (_) {}
  }

  function _wnBuild(items, cur) {
    try {
      const seal = () => { try { localStorage.setItem(WN_KEY, cur); } catch (_) {} };
      const wrap = el('div'); wrap.id = 'whatsnew-banner';
      const card = el('div', 'wn-card');
      const head = el('div', 'wn-head');
      const title = el('span', 'wn-title'); title.textContent = '🎁 מה חדש בגימטריא';
      const x = el('button', 'wn-x'); x.setAttribute('aria-label', 'סגירה'); x.textContent = '✕';
      head.appendChild(title); head.appendChild(x);
      const body = el('div', 'wn-body');
      const ul = el('ul', 'wn-list');
      items.slice(0, 3).forEach(li => ul.appendChild(li.cloneNode(true)));   // עותק של השורה — כולל קישור, אם יש
      body.appendChild(ul);
      const actions = el('div', 'wn-actions');
      const go = el('button', 'wn-go'); go.textContent = 'כל מה שחדש ›';
      const ok = el('button', 'wn-ok'); ok.textContent = 'הבנתי';
      actions.appendChild(go); actions.appendChild(ok);
      card.appendChild(head); card.appendChild(body); card.appendChild(actions);
      wrap.appendChild(card); document.body.appendChild(wrap);
      const dismiss = () => { seal(); wrap.classList.add('wn-out'); setTimeout(() => { try { wrap.remove(); } catch (_) {} }, 300); };
      x.addEventListener('click', dismiss);
      ok.addEventListener('click', dismiss);
      go.addEventListener('click', () => { dismiss(); wnOpenHistory(); });
    } catch (_) {}
  }

  // ---- אתחול ----
  function init() {
    // מספר גרסה במסך ההגדרות

    // מילוי בורר סוגי צורניים
    const sel = $('figType');
    Object.keys(G.FIGURATE).forEach(k => { const o = el('option', '', G.FIGURATE[k].he); o.value = k; sel.appendChild(o); });

    // הגדרות
    if ($('settingsBtn')) $('settingsBtn').onclick = openSettings;
    if ($('settingsClose')) $('settingsClose').onclick = closeSettings;
    if ($('settingsOverlay')) $('settingsOverlay').addEventListener('click', e => { if (e.target === $('settingsOverlay')) closeSettings(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('settingsOverlay') && !$('settingsOverlay').hidden) closeSettings(); });

    $('mainInput').addEventListener('input', () => { heifyPlus($('mainInput')); refresh(); });
    if ($('clearInput')) $('clearInput').addEventListener('click', () => { $('mainInput').value = ''; refresh(); $('mainInput').focus(); });
    if ($('shareBtn')) $('shareBtn').addEventListener('click', shareCurrent);
    $('opA').addEventListener('input', renderHakaahPratit);
    $('opB').addEventListener('input', renderHakaahPratit);
    $('figType').addEventListener('change', renderFigGen);
    $('figN').addEventListener('input', renderFigGen);
    $('diffInput').addEventListener('input', renderDiff);
    $('searchValue').addEventListener('input', runSearch);
    $('searchMethod').addEventListener('change', runSearch);

    document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { switchTab(b.dataset.tab); history.replaceState(null,'','#'+b.dataset.tab); });
    document.querySelectorAll('.scope-toggle button').forEach(b => b.onclick = () => {
      searchScope = b.dataset.scope;
      document.querySelectorAll('.scope-toggle button').forEach(x => x.classList.toggle('active', x === b));
      runSearch();
    });

    // דיפ-לינק: ?q=טקסט  ו-#tab
    const params = new URLSearchParams(location.search);
    // g = ערך מקודד base64url (הקישור החדש); q = טקסט גולמי (תאימות לקישורים ישנים)
    if (params.get('g')) { try { $('mainInput').value = b64uDec(params.get('g')); } catch (_) {} }
    else if (params.get('q')) { $('mainInput').value = params.get('q'); }
    heifyPlus($('mainInput'));
    refresh();
    if (params.get('v')) $('searchValue').value = params.get('v'); // אחרי refresh, שלא יידרס
    loadValuesList();
    // חימום פונטים לכרטיס השיתוף — כדי שהרינדור בזמן לחיצה יהיה מיידי (שומר user-activation)
    try { const tf = getComputedStyle(document.documentElement).getPropertyValue('--font-tanakh').trim() || "'Keter YG'";
      document.fonts.load(`700 120px ${tf}`); document.fonts.load(`800 48px 'Assistant'`); } catch (_) {}
    const sc = params.get('s');
    if (['words','phrases','verses'].includes(sc)) {
      searchScope = sc;
      document.querySelectorAll('.scope-toggle button').forEach(x => x.classList.toggle('active', x.dataset.scope === sc));
    }
    const tab = (location.hash || '').replace('#', '');
    if (['values','ops','primes','figurate','series','search'].includes(tab)) switchTab(tab);
    applyTheme();   // הסקריפט שב-head כבר צבע; כאן נדרך המעבר בזריחה/שקיעה ומסונכרן סרגל המצב
    checkLishkodInstalled();   // נבדק פעם אחת, כדי שהלחיצה תהיה מיידית
    initLishkodLinks();
    showBuild();      // מספר ה-build בשורת היסטוריית הגרסאות
    initWhatsNew();   // באנר "מה חדש" — פעם אחת לכל גרסה (לא למשתמש חדש)
    setTimeout(() => { _rateReady = true; }, 2500);   // באנר הדירוג אף פעם לא בטעינה
    appUpdaterReady();   // אחרון: אישור שהחבילה עלתה תקין + בדיקת עדכון מהאתר (באפליקציה בלבד)
  }
  document.addEventListener('DOMContentLoaded', init);
})();
