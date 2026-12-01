/* Хариултын хуудасны (OMR) байршил ба хэвлэх загвар.
   Бүх хэмжээ мм-ээр. Хэвлэх болон уншуулах хоёр яг ижил байршлыг ашиглана. */
const SHEET = {
  W: 148, H: 210,                    // A5
  MARK: 6,                           // булангийн тэмдэгт дөрвөлжин
  M: [[11, 11], [137, 11], [137, 199], [11, 199]], // TL, TR, BR, BL төвүүд
  QR: { x: 104, y: 15, s: 24 },
  COLS: [13, 54.5, 96], COL_Y0: 52, COL_Y1: 194,
  MC: { rowH: 5.2, x0: 9.5, pitch: 6.2, r: 1.8 },
  FILL: { headH: 5.2, rowH: 4.3, x0: 6.6, pitch: 3.65, r: 1.55, gap: 1.6 },
  CODE: { x: 38, y: 29.4, w: 6.4, h: 7.8, pitch: 7.0, n: 4 },  // сурагчийн 4 оронтой код
  WRITE: { headH: 4.2, rowH: 10.6, x0: 6, bw: 6.4, bh: 7.8, pitch: 7.1, gap: 1.6 }
};
const isWriteMode = exam => !!exam && exam.fillMode === 'write';

function sheetLayout(questions, exam, mode) {
  const S = SHEET, write = mode ? mode === 'w' : isWriteMode(exam);
  const boxes = [];    // гараар бичих нүд {q, letter, x, y, w, h}
  const bubbles = [];  // {q, kind:'mc'|'fill', opt|letter,digit, x,y,r}
  const items = [];    // хэвлэхэд зориулсан бичвэрүүд
  const W = S.WRITE, colW = S.COLS[1] - S.COLS[0] - 1;
  // гараар бичих нүдийг багананд багтах хэмжээгээр томруулах коэффициент
  const maxLen = Math.max(1, ...questions.filter(q => q.type !== 'mc').flatMap(q => fillGroups(q).map(g => g.length)));
  const gMax = Math.min(1.3, (colW - W.x0) / ((maxLen - 1) * W.pitch + W.bw));

  // 1) блокууд (өндөр нь f=1 үеийнх)
  const blocks = questions.map((q, qi) => {
    if (q.type === 'mc') {
      const n = Math.max(2, Math.min(5, (q.options || []).filter(o => String(o).trim() !== '').length || 5));
      return { h: S.MC.rowH, emit(x0, y, f) {
        const cy = y + S.MC.rowH * f / 2;
        items.push({ t: 'num', x: x0, y: cy, text: (qi + 1) + '.' });
        for (let k = 0; k < n; k++) bubbles.push({ q: qi, kind: 'mc', opt: k, x: x0 + S.MC.x0 + k * S.MC.pitch, y: cy, r: S.MC.r, label: LETTERS[k] });
      } };
    }
    const groups = fillGroups(q);
    if (write) {
      return { h: W.headH + groups.length * W.rowH + W.gap, emit(x0, y, f, g) {
        items.push({ t: 'num', x: x0 - 1.2, y: y + W.headH * f / 2, text: (qi + 1) + '.', left: true });
        let yy = y + W.headH * f, li = 0;
        groups.forEach((gr, gi) => {
          const by = yy + 2.2 * g, bh = W.bh * g, bw = W.bw * g;
          if (groups.length > 1) items.push({ t: 'glabel', x: x0, y: by + bh / 2, text: (gi + 1) + ')' });
          for (let j = 0; j < gr.length; j++, li++) {
            const bx = x0 + W.x0 + j * W.pitch * g;
            items.push({ t: 'blet', x: bx, y: by - 2.1, text: FILL_LETTERS[li] });
            boxes.push({ q: qi, letter: li, x: bx, y: by, w: bw, h: bh });
          }
          yy += W.rowH * f;
        });
      } };
    }
    const nL = fillLetterCount(q), F = S.FILL;
    return { h: F.headH + nL * F.rowH + F.gap, emit(x0, y, f) {
      items.push({ t: 'fillhead', x: x0, y: y + F.headH * f / 2, text: (qi + 1) + '.', digitsX: x0 + F.x0, pitch: F.pitch });
      let yy = y + F.headH * f, li = 0;
      groups.forEach((gr, gi) => {
        if (gi > 0) items.push({ t: 'sep', x: x0 + 3, y: yy, w: 37 });
        for (let j = 0; j < gr.length; j++, li++) {
          const cy = yy + F.rowH * f / 2;
          items.push({ t: 'letter', x: x0, y: cy, text: FILL_LETTERS[li] });
          for (let d = 0; d < 10; d++) bubbles.push({ q: qi, kind: 'fill', letter: li, digit: d, x: x0 + F.x0 + d * F.pitch, y: cy, r: F.r, label: String(d) });
          yy += F.rowH * f;
        }
      });
    } };
  });

  // 2) баганад тэнцүү хуваах (хамгийн бага өндөр T-г хоёртын хайлтаар)
  const nC = S.COLS.length, avail = S.COL_Y1 - S.COL_Y0;
  const assign = T => {
    const cols = [[]], hs = [0];
    for (const b of blocks) {
      if (hs[hs.length - 1] + b.h > T + 1e-6 && cols[cols.length - 1].length) { cols.push([]); hs.push(0); }
      cols[cols.length - 1].push(b); hs[hs.length - 1] += b.h;
    }
    return { cols, hs };
  };
  const total = blocks.reduce((a, b) => a + b.h, 0);
  let lo = Math.max(0, ...blocks.map(b => b.h)), hi = Math.max(lo, total);
  for (let it = 0; it < 40; it++) { const mid = (lo + hi) / 2; if (assign(mid).cols.length <= nC) hi = mid; else lo = mid; }
  const A = assign(hi);
  const maxH = Math.max(1, ...A.hs);
  const overflow = A.cols.length > nC || maxH > avail + 1e-6;
  // 3) сул зайг тэгш хуваарилах: мөр хоорондын зайг томруулна
  const f = overflow ? 1 : Math.min(1.75, avail / maxH);
  const g = Math.max(1, Math.min(f, gMax));
  A.cols.forEach((col, ci) => {
    let y = S.COL_Y0;
    const x0 = S.COLS[Math.min(ci, nC - 1)];
    for (const b of col) { b.emit(x0, y, f, g); y += b.h * f; }
  });
  const C = S.CODE;
  const codeBoxes = Array.from({ length: C.n }, (_, i) => ({ q: -1, letter: i, x: C.x + i * C.pitch, y: C.y, w: C.w, h: C.h }));
  return { bubbles, boxes, codeBoxes, items, overflow, scale: f };
}

function qrSvg(text, sizeMm) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c},${r}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" style="width:${sizeMm}mm;height:${sizeMm}mm"><path d="${path}" fill="#000"/></svg>`;
}

function qrText(examId, variant, code, mode) { return `SG1|${examId}|${variant}|${code || ''}|${mode || 'b'}`; }
function parseQr(t) {
  const p = String(t || '').split('|');
  if (p[0] !== 'SG1' || p.length < 4) return null;
  return { examId: p[1], variant: +p[2], code: p[3] || '', mode: p[4] === 'w' ? 'w' : p[4] === 'b' ? 'b' : null };
}

/* Хариултын хуудасны HTML (нэг A5 хуудас) */
function renderSheet(exam, vi, student, opts = {}) {
  const S = SHEET;
  const qs = DB.variantQuestions(exam, vi);
  const L = sheetLayout(qs, exam);
  const mm = v => v.toFixed(2) + 'mm';
  let h = `<div class="page sheet">`;
  for (const [cx, cy] of S.M) h += `<div class="mark" style="left:${mm(cx - S.MARK / 2)};top:${mm(cy - S.MARK / 2)};width:${mm(S.MARK)};height:${mm(S.MARK)}"></div>`;
  h += `<div class="qr" style="left:${mm(S.QR.x)};top:${mm(S.QR.y)}">${qrSvg(qrText(exam.id, vi + 1, student && student.code, isWriteMode(exam) ? 'w' : 'b'), S.QR.s)}</div>`;
  const sch = DB.data.settings.school;
  h += `<div class="sh-head" style="left:18mm;top:13.5mm;width:84mm;max-height:13mm;overflow:hidden">
    <div class="sh-title">ХАРИУЛТЫН ХУУДАС</div>
    ${sch ? `<div class="sh-school">${esc(sch)}</div>` : ''}
    <div class="sh-exam">${esc(exam.name)}</div>
  </div>`;
  h += `<div class="sh-cell" style="left:18mm;top:27mm;width:17mm;height:10.5mm">Хувилбар<b>${vi + 1}</b></div>`;
  h += `<div class="sh-clab" style="left:${mm(S.CODE.x)};top:26.6mm">Код (4 оронтой тоо)</div>`;
  const cd = student && /^\d{4}$/.test(student.code) ? student.code : '';
  L.codeBoxes.forEach((b, i) => { h += `<div class="wbox code" style="left:${mm(b.x)};top:${mm(b.y)};width:${mm(b.w)};height:${mm(b.h)}">${cd ? cd[i] : ''}</div>`; });
  h += `<div class="sh-cell" style="left:69mm;top:27mm;width:31mm;height:10.5mm">Анги<b>${student ? esc(student.cls) : ''}</b></div>`;
  h += `<div class="sh-name" style="left:18mm;top:38.6mm;width:84mm">${opts.printName && student ? esc(student.last + ' ' + student.first) : ''}</div>`;
  h += `<div class="sh-instr" style="left:14mm;top:42.5mm;width:120mm">Хар/хөх үзгээр дугуйг <b>бүрэн</b> будна:
    <span class="bub-ex filled"></span> зөв, <span class="bub-ex"></span><span class="bub-ex half"></span> буруу.
    Хуудсыг нугалж, бохирдуулж болохгүй. ${isWriteMode(exam) ? 'Нөхөх даалгаварт нүд бүрт <b>нэг цифрийг</b> нүдний дотор томоор, тод бичнэ: <span class="wsample">0 1 2 3 4 5 6 7 8 9</span>' : 'Нөхөх даалгаварт үсэг бүрт нэг цифр будна.'}</div>`;
  h += `<div class="sh-line" style="top:48.5mm"></div>`;
  for (const it of L.items) {
    if (it.t === 'num') h += `<div class="sh-num${it.left ? ' fh' : ''}" style="left:${mm(it.x)};top:${mm(it.y - 2)};width:7.3mm">${it.text}</div>`;
    else if (it.t === 'glabel') h += `<div class="sh-let" style="left:${mm(it.x)};top:${mm(it.y - 1.7)}">${it.text}</div>`;
    else if (it.t === 'blet') h += `<div class="sh-blet" style="left:${mm(it.x)};top:${mm(it.y)}">${it.text}</div>`;
    else if (it.t === 'fillhead') {
      h += `<div class="sh-num fh" style="left:${mm(it.x - 1.2)};top:${mm(it.y - 2)};width:6mm">${it.text}</div>`;
      for (let d = 0; d < 10; d++) h += `<div class="sh-dig" style="left:${mm(it.digitsX + d * it.pitch - 1.5)};top:${mm(it.y - 1.4)}">${d}</div>`;
    } else if (it.t === 'letter') h += `<div class="sh-let" style="left:${mm(it.x + 1.4)};top:${mm(it.y - 1.7)}">${it.text}</div>`;
    else if (it.t === 'sep') h += `<div class="sh-sep" style="left:${mm(it.x)};top:${mm(it.y)};width:${mm(it.w)}"></div>`;
  }
  for (const b of L.bubbles) {
    const d = b.r * 2;
    const filled = opts.key && isKeyBubble(qs[b.q], b);
    h += `<div class="bub ${b.kind}${filled ? ' key' : ''}" style="left:${mm(b.x - b.r)};top:${mm(b.y - b.r)};width:${mm(d)};height:${mm(d)}">${b.kind === 'mc' ? b.label : ''}</div>`;
  }
  const digits = q => q.answer.replace(/[^0-9]/g, '');
  for (const b of L.boxes) h += `<div class="wbox" style="left:${mm(b.x)};top:${mm(b.y)};width:${mm(b.w)};height:${mm(b.h)};line-height:${mm(b.h)}">${opts.key ? digits(qs[b.q])[b.letter] : ''}</div>`;
  h += `<div class="sh-foot" style="left:18mm;top:203mm;width:112mm">${esc(exam.id)} · хувилбар ${vi + 1} · ${qs.length} даалгавар${L.overflow ? ' · <b style="color:red">БАГТААГҮЙ!</b>' : ''}</div>`;
  h += `</div>`;
  return h;
}

function isKeyBubble(q, b) {
  if (b.kind === 'mc') return LETTERS[b.opt] === q.answer;
  const digits = q.answer.replace(/[^0-9]/g, '');
  return +digits[b.letter] === b.digit;
}

/* Шалгалтын материалыг A5 хуудсуудад хуваах */
function questionHtml(q, n) {
  const img = q.image ? `<img class="q-img" src="${esc(q.image)}" alt="">` : '';
  let body = `<div class="q-text"><b class="q-n">${n}.</b> ${q.type === 'fill' ? renderBlanks(q.text) : q.text}</div>`;
  if (q.type === 'mc') {
    const opts = (q.options || []).filter(o => String(o).trim() !== '');
    const plain = opts.map(o => String(o).replace(/<[^>]+>/g, ''));
    const maxLen = Math.max(...plain.map(s => s.length));
    const cls = maxLen <= 9 ? 'row5' : maxLen <= 22 ? 'row2' : 'row1';
    body += `<div class="q-opts ${cls}">` + opts.map((o, k) => `<div><b>${LETTERS[k]}.</b> ${o}</div>`).join('') + `</div>`;
  }
  const pts = q.type === 'fill' ? `<span class="q-pts">(${fmtNum(+q.points)} оноо)</span>` : '';
  return `<div class="q-block ${q.image ? 'has-img' : ''}">${img}${body}${pts}<div style="clear:both"></div></div>`;
}

function materialHeader(exam, vi, student) {
  const S = DB.data.settings, sch = S.school;
  const max = DB.variantQuestions(exam, vi).reduce((a, q) => a + (+q.points || 0), 0);
  const approve = S.approver ? `<div class="m-approve">
      <div class="m-stamp"></div>
      <div class="m-ap-t"><b>БАТЛАВ.</b>${S.approverTitle ? `<div>${esc(S.approverTitle)}</div>` : ''}
        <div class="m-sig"><span class="m-line"></span>${esc(S.approver)}</div></div>
    </div>` : '';
  return `${approve || sch ? `<div class="m-top-row"><div class="m-school">${esc(sch || '')}</div>${approve}</div>` : ''}
  <div class="m-head">
    <div class="m-top"><span>Хугацаа: ${exam.duration || 40} мин</span><span>Нийт ${fmtNum(max)} оноо</span></div>
    <div class="m-title">${esc(exam.name)}</div>
    <div class="m-sub"><span class="m-var">Хувилбар ${vi + 1}</span>
      <span>Код: <b>${student ? esc(student.code) : '__________'}</b></span>
      <span>Анги: <b>${student ? esc(student.cls) : '______'}</b></span></div>
    <div class="m-note">${isWriteMode(exam) ? 'Сонгох даалгаврын хариултыг будаж, нөхөх даалгаврын хариултын цифрийг хариултын хуудасны нүдэнд бичнэ.' : 'Сонгох даалгаврын хариулт, нөхөх даалгаврын цифрүүдийг хариултын хуудсанд будна.'}</div>
  </div>`;
}

/* Хувилбарыг maxPages хуудсанд багтаах: эхлээд ердийн хэмжээгээр, хэтэрвэл үсэг, зайг шат шатаар нягтруулна */
function fitMaterial(root, exam, vi, student, withSheet, maxPages) {
  for (let level = 0; level <= 4; level++) {
    const tmp = document.createElement('div');
    root.appendChild(tmp);
    const n = appendMaterial(tmp, exam, vi, student, withSheet, level);
    if (n <= maxPages || level === 4) {
      while (tmp.firstChild) root.insertBefore(tmp.firstChild, tmp);
      tmp.remove();
      return { pages: n, level };
    }
    tmp.remove();
  }
}

/* Контейнер дотор хуудсуудыг үүсгэж, DOM-оор хэмжин хуваана */
function appendMaterial(root, exam, vi, student, withSheet = true, level = 0) {
  const qs = DB.variantQuestions(exam, vi);
  const pages = [];
  const newPage = () => {
    const p = document.createElement('div');
    p.className = 'page material' + (level ? ' c' + level : '');
    p.innerHTML = '<div class="m-body"></div><div class="m-foot"></div>';
    root.appendChild(p);
    pages.push(p);
    return p.firstChild;
  };
  let body = newPage();
  body.insertAdjacentHTML('beforeend', materialHeader(exam, vi, student));
  qs.forEach((q, i) => {
    body.insertAdjacentHTML('beforeend', questionHtml(q, i + 1));
    if (body.scrollHeight > body.clientHeight + 1 && body.children.length > 1) {
      const last = body.lastElementChild;
      body = newPage();
      body.appendChild(last);
    }
  });
  pages.forEach((p, i) => {
    p.querySelector('.m-foot').textContent = `Хувилбар ${vi + 1} · ${i + 1}/${pages.length + (withSheet ? 1 : 0)}`;
  });
  return pages.length;
}

/* Зураг ачаалагдсаны дараа хуудсыг дахин хуваах шаардлагатай тул зургийг урьдчилан ачаална */
function preloadImages(urls) {
  return Promise.all([...new Set(urls.filter(Boolean))].map(u => new Promise(res => {
    const im = new Image(); im.onload = im.onerror = res; im.src = u;
  })));
}
