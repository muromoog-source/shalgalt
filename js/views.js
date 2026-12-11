/* Анализын тойм (шалгалт → анги) ба үр дүнгийн ойлгомжтой цонх */

/* Сурагчийн ангийн нэр (бүртгэлгүй бол үр дүнд хадгалсан анги) */
const resCls = r => { const s = DB.studentByCode(r.code); return s ? s.cls : (r.cls || 'Тодорхойгүй'); };
const gradeIdx = p => GRADES.indexOf(letterGrade(p));
const gradeBadge = p => `<span class="gbadge" style="background:${GRADE_COL[gradeIdx(p)]}">${letterGrade(p)}</span>`;

/* Шалгалтын тухайн ангиудын мэдээлэл: уншуулсан/нийт сурагч, дундаж */
function examClassStats(e) {
  const rows = ANA.rows(e);
  const byCls = new Map();
  DB.classes().filter(c => !e.grade || parseInt(c, 10) === +e.grade).forEach(c => byCls.set(c, []));
  rows.forEach(x => { if (!byCls.has(x.cls)) byCls.set(x.cls, []); byCls.get(x.cls).push(x); });
  return { rows, list: [...byCls.entries()].sort((a, b) => byClass(a[0], b[0])).map(([cls, rs]) => {
    const total = DB.data.students.filter(s => s.cls === cls).length;
    return { cls, rows: rs, n: rs.length, total, S: rs.length ? ANA.summary(rs) : null, pend: rs.filter(x => x.g.details.some(d => d.pending)).length };
  }) };
}

/* Түвшин 1: шалгалтууд; Түвшин 2: сонгосон шалгалтын ангиуд */
function anaOverview(v, st) {
  const open = (exam, cls) => { Object.assign(st, { exam, cls: cls || '', grade: '', onlySel: false, variant: 0, view: 'exam' }); App.refresh(); };
  if (st.view === 'classes' && DB.exam(st.exam)) {
    const e = DB.exam(st.exam), { rows, list } = examClassStats(e), S = rows.length ? ANA.summary(rows) : null;
    v.innerHTML = pageHead('Анализ', 'Ангиа сонгоход тухайн ангийн дэлгэрэнгүй анализ нээгдэнэ.', `<button class="btn" id="ovBack">← Бүх шалгалт</button>`) + `
      <div class="ov-head"><div><h2 style="margin:0">${esc(e.name)}</h2><div class="mut">${rows.length} сурагчийн хуудас уншуулсан</div></div></div>
      <div class="ov-grid">${list.map(c => {
        const p = c.total ? Math.min(100, c.n / c.total * 100) : (c.n ? 100 : 0);
        return `<div class="ov-card ${c.n ? '' : 'empty'}" data-cls="${esc(c.cls)}">
          <div class="ov-top"><b class="ov-cls">${esc(c.cls)}</b>${c.S ? gradeBadge(c.S.meanP) : ''}</div>
          <div class="ov-count"><b>${c.n}</b><span>/ ${c.total || '?'} сурагч уншуулсан</span></div>
          <div class="bar ${p >= 100 ? 'g' : p > 0 ? '' : 'r'}"><i style="width:${p}%"></i></div>
          ${c.S ? `<div class="ov-kpi"><span>Дундаж <b>${fmtNum(c.S.meanP)}%</b></span><span>Амжилт <b>${fmtNum(c.S.pass)}%</b></span><span>Чанар <b>${fmtNum(c.S.quality)}%</b></span></div>` : '<div class="mut small">Хуудас уншуулаагүй</div>'}
          ${c.total > c.n ? `<a href="#" class="small" data-miss="${esc(c.cls)}">${c.total - c.n} сурагч дутуу →</a>` : c.n ? '<span class="small" style="color:var(--ok)">✓ Бүгд уншуулсан</span>' : ''}
          ${c.pend ? `<span class="small" style="color:var(--warn)">✍ ${c.pend} сурагчийн задгай оноо дутуу</span>` : ''}
        </div>`; }).join('') || '<div class="card empty">Анги алга</div>'}</div>
      ${S ? `<div class="ov-total" data-all="1">
        <div class="ov-top"><h3 style="margin:0">📊 Ерөнхий дүгнэлт — бүх анги нэгтгэсэн</h3>${gradeBadge(S.meanP)}</div>
        <div class="ov-kpi big"><span><b>${S.n}</b> сурагч</span><span>Дундаж оноо <b>${fmtNum(S.mean)}/${fmtNum(S.maxPts)}</b></span><span>Гүйцэтгэл <b>${fmtNum(S.meanP)}%</b></span><span>Амжилт <b>${fmtNum(S.pass)}%</b></span><span>Чанар <b>${fmtNum(S.quality)}%</b></span></div>
        <div class="ov-dist">${GRADES.map((k, i) => `<div title="${k} (${gradeRange(i)}): ${S.grades[k]} сурагч"><i style="height:${S.n ? Math.max(2, S.grades[k] / Math.max(...GRADES.map(g => S.grades[g])) * 70) : 0}%;background:${GRADE_COL[i]}"></i><b>${S.grades[k]}</b><span>${k}</span></div>`).join('')}</div>
        <div class="row" style="justify-content:flex-end"><button class="btn pri">Дэлгэрэнгүй анализ, дүгнэлт →</button></div></div>` : ''}`;
    $('#ovBack').onclick = () => { st.view = 'list'; App.refresh(); };
    if ($('.ov-total', v)) $('.ov-total', v).onclick = () => open(e.id, '');
    $('.ov-grid', v).onclick = ev => {
      const m = ev.target.closest('[data-miss]');
      if (m) { ev.preventDefault(); App.state.res = Object.assign(App.state.res || {}, { exam: e.id, cls: m.dataset.miss, tab: 'miss' }); return App.go('results'); }
      const c = ev.target.closest('.ov-card'); if (!c) return;
      if (c.classList.contains('empty')) return toast('Энэ ангийн хуудас уншуулаагүй байна', 'warn');
      open(e.id, c.dataset.cls);
    };
    return;
  }
  const nRes = e => DB.data.results.filter(r => r.examId === e.id).length;
  const exams = App.exams().map((e, i) => [e, nRes(e), i]).sort((a, b) => (b[1] > 0) - (a[1] > 0) || a[2] - b[2]).map(a => a[0]);
  v.innerHTML = pageHead('Анализ', 'Шалгалтаа сонгоход ангиуд болон хэдэн сурагч уншуулсан нь харагдана.') + (exams.length ? `
    <div class="ov-grid">${exams.map(e => {
      const { rows, list } = examClassStats(e), S = rows.length ? ANA.summary(rows) : null;
      const withRes = list.filter(c => c.n);
      return `<div class="ov-card exam ${rows.length ? '' : 'empty'}" data-exam="${esc(e.id)}">
        <div class="ov-top"><b>${esc(e.name)}</b>${S ? gradeBadge(S.meanP) : ''}</div>
        <div class="ov-count"><b>${rows.length}</b><span>сурагч уншуулсан · ${withRes.length} анги</span></div>
        ${S ? `<div class="ov-kpi"><span>Дундаж <b>${fmtNum(S.meanP)}%</b></span><span>Амжилт <b>${fmtNum(S.pass)}%</b></span><span>Чанар <b>${fmtNum(S.quality)}%</b></span></div>` : '<div class="mut small">Үр дүн алга</div>'}
        <div class="ov-chips">${list.filter(c => c.n || c.total).slice(0, 12).map(c => `<span class="chip ${c.n ? (c.total && c.n >= c.total ? 'g' : 'y') : ''}">${esc(c.cls)} <b>${c.n}/${c.total || '?'}</b></span>`).join('')}</div>
      </div>`; }).join('')}</div>` : '<div class="card empty">Шалгалт алга</div>');
  $('.ov-grid', v) && ($('.ov-grid', v).onclick = ev => { const c = ev.target.closest('[data-exam]'); if (!c) return; st.exam = c.dataset.exam; st.view = 'classes'; App.refresh(); });
}

/* Үр дүнгийн цонх. x = ANA.rows()-ийн мөр (r, qs, g, name, cls, code, variant, score, max, p) */
function resultPopup(x, e, onEdit) {
  const d = x.g.details;
  const cnt = { ok: 0, part: 0, bad: 0, blank: 0, pend: 0 };
  const tiles = x.qs.map((q, i) => {
    const a = x.r.answers[i], di = d[i];
    let st = di.pending ? 'pend' : di.ok ? 'ok' : di.s > 0 ? 'part' : 'bad';
    const empty = a == null || a === '' || (q.type === 'fill' && fillBlank(a));
    if (st === 'bad' && empty && q.type !== 'open') st = 'blank';
    cnt[st]++;
    const shown = q.type === 'mc' ? (a === '*' ? 'олон' : a ? optL(q, LETTERS.indexOf(a)) : '–') : q.type === 'open' ? (di.pending ? '?' : fmtNum(di.s)) : (empty ? '–' : String(a).replace(/_/g, ''));
    const key = q.type === 'open' ? `/${fmtNum(+q.points)}` : (st === 'ok' ? '' : keyShow(q));
    return `<div class="rt ${st}" title="${esc(q.topic)} · ${fmtNum(di.s)}/${fmtNum(+q.points)} оноо"><i>${i + 1}</i><b>${esc(shown)}</b>${key ? `<s>${esc(key)}</s>` : ''}</div>`;
  }).join('');
  const byT = {}; x.qs.forEach((q, k) => { const o = byT[q.topic] = byT[q.topic] || [0, 0]; o[0] += d[k].s; o[1] += +q.points; });
  const gi = gradeIdx(x.p);
  const m = modal(`<div class="rp-pop">
    <div class="rp-pop-head">
      <div class="ring" style="--p:${x.p};--c:${GRADE_COL[gi]}"><div><b>${letterGrade(x.p)}</b><span>${fmtNum(x.p)}%</span></div></div>
      <div class="grow"><h2>${esc(x.name)}</h2>
        <div class="mut">${esc(x.cls)} анги · код ${esc(x.code)}</div>
        <div class="mut">${esc(e.name)} · хувилбар ${esc(varName(e, (x.variant || 1) - 1))}</div>
        <div class="score-line"><b>${fmtNum(x.score)}</b> / ${fmtNum(x.max)} оноо</div></div>
    </div>
    <div class="rp-legend"><span class="ok">✓ Зөв ${cnt.ok}</span>${cnt.part ? `<span class="part">◐ Хагас ${cnt.part}</span>` : ''}<span class="bad">✗ Буруу ${cnt.bad}</span>${cnt.blank ? `<span class="blank">○ Хоосон ${cnt.blank}</span>` : ''}${cnt.pend ? `<span class="pend">✍ Задгай оноо оруулаагүй ${cnt.pend}</span>` : ''}</div>
    <h3>Даалгавар бүрээр <span class="mut small">(том үсэг — сурагчийн хариулт, жижиг — зөв хариулт)</span></h3>
    <div class="rt-grid">${tiles}</div>
    <h3>Сэдвээр</h3>
    <div class="rp-topics">${Object.entries(byT).map(([t, [s, mx]]) => { const p = mx ? s / mx * 100 : 0; return `<div class="prog2"><span>${esc(t)}</span><div class="bar ${p >= 70 ? 'g' : p >= 50 ? 'y' : 'r'}"><i style="width:${p}%"></i></div><b>${fmtNum(s)}/${fmtNum(mx)}</b></div>`; }).join('')}</div>
    <div class="row" style="justify-content:flex-end;margin-top:14px">${onEdit ? '<button class="btn" id="rpEd">✏ Засах</button>' : ''}<button class="btn pri" id="rpCl">Хаах</button></div>
  </div>`, { wide: true });
  $('#rpCl', m.el).onclick = () => m.close();
  if (onEdit) $('#rpEd', m.el).onclick = () => { m.close(); onEdit(); };
  return m;
}

/* Хадгалсан үр дүнгээс popup нээх */
function openResult(r) {
  const e = DB.exam(r.examId); if (!e) return toast('Шалгалт олдсонгүй', 'err');
  if (!r.variant) return editResult(r);
  const x = ANA.rows(e).find(y => y.code === r.code);
  if (x) resultPopup(x, e, () => editResult(r));
}
