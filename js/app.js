/* Үндсэн интерфейс */
const App = {
  page: 'home', state: {}, charts: [],

  init() {
    DB.load();
    $('#tabs').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (!b) return; if (b.dataset.p === '__more') return openMenu(); this.go(b.dataset.p); });
    window.addEventListener('hashchange', () => this.fromHash());
    window.addEventListener('afterprint', () => document.body.classList.remove('print-view'));
    this.drawSubject();
    $('#subjSel').onchange = e => this.setSubject(e.target.value);
    this.fromHash();
    Sync.init();
  },
  fromHash() {
    const [p, arg] = location.hash.replace('#', '').split('/');
    this.go(p || 'home', arg ? decodeURIComponent(arg) : undefined, true);
  },
  go(p, arg, fromHash, keepScroll) {
    const y = window.scrollY;
    const nb = document.getElementById('syncNew'); if (nb) { nb.remove(); if (typeof Sync !== 'undefined') Sync.pending = 0; }
    if (!Pages[p]) p = 'home';
    if (this.page === 'scan' && p !== 'scan') { Scanner.stop(); document.body.classList.remove('scanning'); }
    this.page = p;
    if (!fromHash) history.replaceState(null, '', '#' + p + (arg ? '/' + encodeURIComponent(arg) : ''));
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
    document.body.classList.toggle('show-print', p === 'print');
    if (p !== 'print') $('#printRoot').innerHTML = '';
    this.charts.forEach(c => c.destroy()); this.charts = [];
    const old = $('#view'), v = old.cloneNode(false);   // хуучин listener-үүдийг цэвэрлэнэ
    old.replaceWith(v);
    this.state.arg = arg;
    Pages[p](v, arg);
    window.scrollTo(0, keepScroll ? y : 0);
  },
  refresh() { this.go(this.page, this.state.arg, true, true); },   // байрлалаа хадгална
  /* Сонгосон хичээлийн шалгалтууд ('' = бүх хичээл) */
  subject: (() => { try { return localStorage.getItem('shalgalt_subject') || ''; } catch (e) { return ''; } })(),
  exams() { return DB.data.exams.filter(e => !this.subject || (e.subject || 'Физик') === this.subject); },
  subjects() { return [...new Set(DB.data.exams.map(e => e.subject || 'Физик').concat(DB.data.questions.map(qSubject)))].sort(byClass); },
  setSubject(s) { this.subject = s; try { localStorage.setItem('shalgalt_subject', s); } catch (e) {} this.drawSubject(); this.refresh(); },
  drawSubject() {
    const el = $('#subjSel'); if (!el) return;
    el.innerHTML = `<option value="">📘 Бүх хичээл</option>` + this.subjects().map(s => `<option ${s === this.subject ? 'selected' : ''}>${esc(s)}</option>`).join('');
  },
  examOptions(sel, withEmpty) {
    return (withEmpty ? '<option value="">— сонгох —</option>' : '') +
      this.exams().map(e => `<option value="${esc(e.id)}" ${e.id === sel ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
  },
  classOptions(sel, all) {
    return (all ? `<option value="">${all}</option>` : '') + DB.classes().map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
  },
  setPageSize(sz, margin = '0') { $('#pageSize').textContent = `@page { size: ${sz}; margin: ${margin}; }`; }
};

const Pages = {};

/* Хуудасны толгой: гарчиг + товч тайлбар + үйлдлүүд */
function pageHead(title, desc, actions = '') {
  return `<div class="page-head"><div class="ph-t"><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div>${actions ? `<div class="ph-a">${actions}</div>` : ''}</div>`;
}

/* ============================================================ НҮҮР */
Pages.home = v => {
  const d = DB.data;
  const nCls = DB.classes().length, nRes = d.results.length;
  const steps = [
    ['students', 'Сурагчдаа оруулах', 'Excel файлаар (хуудас бүр = анги). Сурагч бүрт 4 оронтой код автоматаар олгоно.', d.students.length > 0],
    ['exams', 'Шалгалтаа бэлдэх', 'Бэлэн 4 хувилбартай физикийн шалгалт эсвэл сангаас өөрөө бүрдүүлнэ.', d.exams.length > 0],
    ['print', 'Хэвлэх', 'Материал ба QR кодтой хариултын хуудас. A4 дээр 2-оор хэвлэнэ.', false],
    ['scan', 'Утсаар уншуулах', 'Камераар хуудсыг харуулахад автоматаар дүгнэнэ.', nRes > 0],
    ['analysis', 'Анализ харах', 'Анги, даалгавар, сэдэв бүрээр нарийвчилсан тайлан.', false]
  ];
  v.innerHTML = `
  <div class="hero">
    <div class="grow"><h1>Шалгалтын систем</h1><p>Хэвлэх → утсаар уншуулах → анализ. Бүх ажил энэ нэг сайтад.</p></div>
    <button class="btn light lg" data-go="print">🖨 Хэвлэх</button>
    <button class="btn ghost lg" data-go="scan">📷 Уншуулах</button>
  </div>
  <div class="grid-stats" style="margin-bottom:16px">
    <div class="stat"><b>${d.students.length}</b><span>сурагч · ${nCls} анги</span></div>
    <div class="stat"><b>${d.questions.length}</b><span>асуулт санд</span></div>
    <div class="stat"><b>${d.exams.length}</b><span>шалгалт</span></div>
    <div class="stat"><b>${nRes}</b><span>уншуулсан хуудас</span></div>
  </div>
  ${examProgress()}
  <div class="two">
    <div><h3>Ажлын дараалал</h3>
      <div class="flow">${steps.map(([p, t, dsc, done], i) => `<div class="flow-i ${done ? 'done' : ''}" data-go="${p}"><span class="n">${done ? '✓' : i + 1}</span><div><b>${t}</b><span>${dsc}</span></div></div>`).join('')}</div>
    </div>
    <div class="card" style="margin:0"><h3>📱 Утсаар уншуулах</h3>
      <ol class="small" style="margin:0 0 10px;padding-left:18px;line-height:1.65">
        <li>Доорх QR-ыг утсаараа уншуулж сайтыг нээнэ.</li>
        <li><b>Тохиргоо → Supabase</b>-д нэвтэрвэл өгөгдөл автоматаар нэгдэнэ.</li>
        <li><b>Уншуулах → Камер</b>: 4 хар тэмдэг бүгд харагдахаар барина.</li>
        <li>Шалгаад <b>Хадгалах</b> дарна.</li>
      </ol>
      <div class="row"><div id="siteQr" style="width:96px"></div><div class="mut small" style="word-break:break-all;flex:1">${esc(location.href.split('#')[0])}</div></div>
    </div>
  </div>`;
  $$('[data-go]', v).forEach(s => s.onclick = () => App.go(s.dataset.go));
  $$('[data-res]', v).forEach(s => s.onclick = () => { App.state.res = Object.assign(App.state.res || {}, { exam: s.dataset.res, tab: 'miss' }); App.go('results'); });
  try { $('#siteQr').innerHTML = qrSvg(location.href.split('#')[0], 25); } catch (e) {}
};

/* Утасны «Цэс» */
function openMenu() {
  const items = [['Бэлтгэл', [['students', '👥 Сурагчид', 'Жагсаалт, код'], ['bank', '📚 Асуултын сан', 'Асуулт нэмэх, засах'], ['exams', '📝 Шалгалт', 'Хувилбар бүрдүүлэх']]],
    ['Шалгалт авах', [['print', '🖨 Хэвлэх', 'Материал, хуудас'], ['scan', '📷 Уншуулах', 'Камераар дүгнэх']]],
    ['Үр дүн', [['results', '📋 Үр дүн', 'Жагсаалт, засвар'], ['analysis', '📊 Анализ', 'Анги, сэдвээр']]],
    ['', [['settings', '⚙ Тохиргоо', 'Синк, нөөц'], ['home', '🏠 Нүүр', '']]]];
  const m = modal(`<div class="menu-grid">${items.map(([h, xs]) => (h ? `<h4>${h}</h4>` : '<h4>&nbsp;</h4>') + xs.map(([p, t, d]) => `<button data-go="${p}">${t}<small>${d}</small></button>`).join('')).join('')}</div>`);
  m.el.onclick = ev => { const b = ev.target.closest('[data-go]'); if (b) { m.close(); App.go(b.dataset.go); } };
}

/* Шалгалт бүрийн явц: тухайн ангийн түвшний анги бүрээр уншуулсан хуудас / сурагчийн тоо */
function examProgress() {
  const exams = App.exams().filter(e => DB.data.results.some(r => r.examId === e.id));
  if (!exams.length) return '';
  return `<h3>Шалгалтын явц</h3><div class="grid-stats" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-bottom:16px">${exams.map(e => {
    const res = DB.data.results.filter(r => r.examId === e.id);
    const done = new Set(res.map(r => r.code));
    const classes = DB.classes().filter(c => !e.grade || parseInt(c, 10) === +e.grade);
    return `<div class="stat" style="cursor:pointer" data-res="${esc(e.id)}"><div class="small" style="font-weight:600;margin-bottom:6px">${esc(e.name)}</div>
      ${classes.map(c => { const st = DB.data.students.filter(s => s.cls === c); const n = st.filter(s => done.has(s.code)).length; const p = st.length ? n / st.length * 100 : 0;
        return `<div class="prog"><span>${esc(c)}</span><div class="bar ${p >= 100 ? 'g' : p > 0 ? '' : 'r'}"><i style="width:${p}%"></i></div><span class="num">${n}/${st.length}</span></div>`; }).join('') || `<span class="mut small">${res.length} үр дүн</span>`}
    </div>`;
  }).join('')}</div>`;
}

/* ============================================================ ҮР ДҮН */
/* Хичээл → шалгалт салаалсан сонголт */
function resTree(st) {
  const cnt = id => DB.data.results.filter(r => r.examId === id).length;
  const groups = {};
  App.exams().forEach(x => { const k = x.subject || 'Физик'; (groups[k] = groups[k] || []).push(x); });
  const subs = Object.keys(groups).sort(byClass);
  const cur = DB.exam(st.exam);
  if (st.open === undefined || st.openFor !== st.exam) st.openFor = st.exam, st.open = cur ? (cur.subject || 'Физик') : (subs.length === 1 ? subs[0] : null);
  const all = App.exams().reduce((t, x) => t + cnt(x.id), 0);
  return `<div class="card rx-tree" id="rxTree">
    <button class="rt-all ${st.exam ? '' : 'on'}" data-e="">📋 Бүх шалгалт <span class="rt-n">${all}</span></button>
    ${subs.map(k => { const ex = groups[k].slice().sort((a, b) => (+a.grade || 0) - (+b.grade || 0) || collator.compare(a.name, b.name));
      const n = ex.reduce((t, x) => t + cnt(x.id), 0), op = st.open === k, has = cur && (cur.subject || 'Физик') === k;
      return `<div class="rt-sub ${op ? 'open' : ''}">
        <button class="rt-s ${has ? 'cur' : ''}" data-s="${esc(k)}"><span class="rt-ar">▸</span> 📘 ${esc(k)} <span class="mut small">${ex.length} шалгалт</span> <span class="rt-n">${n}</span></button>
        ${op ? `<div class="rt-kids">${ex.map(x => `<button class="rt-e ${x.id === st.exam ? 'on' : ''}" data-e="${esc(x.id)}">${esc(x.name)} <span class="rt-n ${cnt(x.id) ? '' : 'z'}">${cnt(x.id)}</span></button>`).join('')}</div>` : ''}
      </div>`; }).join('')}
  </div>`;
}

Pages.results = v => {
  const st = App.state.res = Object.assign({ exam: '', cls: '', q: '', tab: 'done', sel: new Set() }, App.state.res || {});
  const e = DB.exam(st.exam);
  const clsOf = r => { const s = DB.studentByCode(r.code); return s ? s.cls : (r.cls || 'Тодорхойгүй'); };
  if (st.exam && !App.exams().some(x => x.id === st.exam)) st.exam = '';
  const subjIds = new Set(App.exams().map(x => x.id));
  let rs = DB.data.results.filter(r => subjIds.has(r.examId) && (!st.exam || r.examId === st.exam) && (!st.cls || clsOf(r) === st.cls));
  if (st.q) { const q = st.q.toLowerCase(); rs = rs.filter(r => { const s = DB.studentByCode(r.code); return (r.code + ' ' + (s ? s.last + ' ' + s.first : '')).toLowerCase().includes(q); }); }
  rs.sort((a, b) => (b.scannedAt || 0) - (a.scannedAt || 0));
  // задгай даалгаврын байрлал (шалгалт сонгосон үед)
  const openPos = e ? DB.variantQuestions(e, 0).map((q, i) => q.type === 'open' ? i : -1).filter(i => i >= 0) : [];
  const maxOf = i => Math.max(...e.variants.map((_, k) => +((DB.variantQuestions(e, k)[i] || {}).points || 0)));
  const pendOpen = openPos.length ? rs.filter(r => openPos.some(i => r.answers[i] === '' || r.answers[i] == null)).length : 0;
  if (st.tab === 'open' && !openPos.length) st.tab = 'done';
  // уншуулаагүй сурагчид (шалгалт сонгосон үед)
  const classes = DB.classes().filter(c => !e || !e.grade || parseInt(c, 10) === +e.grade);
  const done = new Set(DB.data.results.filter(r => r.examId === st.exam).map(r => r.code));
  const missing = e ? DB.data.students.filter(s => classes.includes(s.cls) && (!st.cls || s.cls === st.cls) && !done.has(s.code)).sort((a, b) => byClass(a.cls, b.cls) || byName(a, b)) : [];
  v.innerHTML = pageHead('Үр дүн', 'Уншуулсан бүх хуудас. Шүүж хайх, засах, устгах, мөн уншуулаагүй сурагчдыг харах.',
    `<button class="btn pri" onclick="App.go('scan')">📷 Уншуулах</button><button class="btn" id="rxMan">⌨ Гараар оруулах</button><button class="btn" id="rxXls">📤 Excel</button>`) + `
  ${resTree(st)}
  <div class="card"><div class="res-filters">
    <select id="rxC"><option value="">Бүх анги</option>${classes.map(c => `<option ${c === st.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    <input type="search" id="rxQ" placeholder="Код эсвэл нэрээр хайх" value="${esc(st.q)}">
    <div class="seg" id="rxT"><button data-t="done" class="${st.tab === 'done' ? 'on' : ''}">Уншуулсан (${rs.length})</button><button data-t="miss" class="${st.tab === 'miss' ? 'on' : ''}" ${e ? '' : 'disabled title="Шалгалт сонгоно уу"'}>Дутуу${e ? ' (' + missing.length + ')' : ''}</button>${openPos.length ? `<button data-t="open" class="${st.tab === 'open' ? 'on' : ''}">✍ Задгай оноо${pendOpen ? ' (' + pendOpen + ')' : ''}</button>` : ''}</div>
  </div></div>
  <div id="rxBody"></div>
  <div class="actionbar" id="rxBar" hidden><b id="rxCnt"></b><button class="btn bad" id="rxDel">🗑 Сонгосныг устгах</button><button class="btn" id="rxNone">Болих</button></div>`;
  const body = $('#rxBody');
  if (st.tab === 'open' && e && openPos.length) {
    // Багш задгай даалгаврыг шалгасны дараа оноог энд гараар оруулна
    const list = rs.slice().sort((x, y) => byClass(clsOf(x), clsOf(y)) || collator.compare(((DB.studentByCode(x.code) || {}).last || '') + x.code, ((DB.studentByCode(y.code) || {}).last || '') + y.code));
    body.innerHTML = list.length ? `<div class="note info" style="margin-bottom:10px">Задгай даалгаврыг шалгаад оноог оруулна. Хоосон = хараахан оруулаагүй. Утга оруулмагц хадгалагдана (Tab/Enter-ээр дараагийн нүд).</div>
      <div class="tbl-wrap"><table class="t open-grid"><tr><th>Анги</th><th>Код</th><th>Овог нэр</th><th class="c">Хув.</th>${openPos.map(i => `<th class="c">${i + 1}<br><span class="mut small">/${fmtNum(maxOf(i))}</span></th>`).join('')}<th class="num">Задгай</th><th class="num">Нийт</th></tr>
      ${list.map(r => { const s = DB.studentByCode(r.code), qs = DB.variantQuestions(e, (r.variant || 1) - 1), g = gradeAnswers(qs, r.answers);
        return `<tr data-k="${esc(r.examId + '|' + r.code)}"><td>${esc(clsOf(r))}</td><td class="code">${esc(r.code)}</td><td>${s ? esc(s.last + ' ' + s.first) : '–'}</td><td class="c">${r.variant || '–'}</td>
        ${openPos.map(i => `<td class="c"><input class="os" type="number" min="0" max="${qs[i] ? +qs[i].points : 0}" step="0.5" data-i="${i}" value="${esc(r.answers[i] == null ? '' : r.answers[i])}" title="${esc(qs[i] ? qs[i].answer : '')}"></td>`).join('')}
        <td class="num" data-os>${fmtNum(openPos.reduce((t, i) => t + g.details[i].s, 0))}</td><td class="num" data-tot><b>${fmtNum(g.score)}</b>/${fmtNum(g.max)}</td></tr>`; }).join('')}</table></div>` : '<div class="card empty">Үр дүн алга</div>';
    let tmr;
    body.oninput = ev => {
      const t = ev.target; if (!t.classList.contains('os')) return;
      const tr = t.closest('tr'), r = DB.data.results.find(x => x.examId + '|' + x.code === tr.dataset.k); if (!r) return;
      const max = +t.max, v = t.value.trim();
      if (v !== '' && (isNaN(+v) || +v < 0 || +v > max)) { t.style.background = '#fee2e2'; return; }
      t.style.background = v === '' ? '' : '#f0fdf4';
      r.answers[+t.dataset.i] = v; r.openAt = Date.now();
      const g = gradeAnswers(DB.variantQuestions(e, (r.variant || 1) - 1), r.answers);
      tr.querySelector('[data-os]').textContent = fmtNum(openPos.reduce((s, i) => s + g.details[i].s, 0));
      tr.querySelector('[data-tot]').innerHTML = `<b>${fmtNum(g.score)}</b>/${fmtNum(g.max)}`;
      clearTimeout(tmr); tmr = setTimeout(() => DB.save(), 600);
    };
    body.onkeydown = ev => { if (ev.key === 'Enter' && ev.target.classList.contains('os')) { ev.preventDefault(); const ins = $$('input.os', body); const k = ins.indexOf(ev.target); if (ins[k + 1]) ins[k + 1].focus(); } };
  } else if (st.tab === 'miss' && e) {
    body.innerHTML = missing.length ? `<div class="note info" style="margin-bottom:10px">Эдгээр сурагчийн «${esc(e.name)}» шалгалтын хуудас уншуулагдаагүй байна.</div>
      <div class="tbl-wrap"><table class="t"><tr><th>Анги</th><th>Код</th><th>Овог нэр</th><th></th></tr>${missing.map(s => `<tr><td>${esc(s.cls)}</td><td class="code">${esc(s.code)}</td><td>${esc(s.last)} ${esc(s.first)}</td>
      <td class="num"><button class="btn sm" data-man="${esc(s.code)}">⌨ Гараар оруулах</button></td></tr>`).join('')}</table></div>` : '<div class="card empty">✓ Бүх сурагчийн хуудас уншуулагдсан</div>';
  } else {
    body.innerHTML = rs.length ? `<div class="tbl-wrap"><table class="t"><tr><th class="c"><input type="checkbox" id="rxAll"></th><th>Огноо</th>${st.exam ? '' : '<th>Шалгалт</th>'}<th>Анги</th><th>Код</th><th>Овог нэр</th><th class="c">Хув.</th><th class="c" title="Будаагүй/бичээгүй даалгавар">Хоосон</th><th class="num">Оноо</th><th class="num">%</th><th></th></tr>
      ${rs.map(r => { const s = DB.studentByCode(r.code), x = DB.exam(r.examId); const g = x && r.variant ? gradeAnswers(DB.variantQuestions(x, r.variant - 1), r.answers) : { score: 0, max: 0 }; const k = r.examId + '|' + r.code;
        return `<tr class="clk" data-open="${esc(k)}" title="Дэлгэрэнгүй харах"><td class="c"><input type="checkbox" data-k="${esc(k)}" ${st.sel.has(k) ? 'checked' : ''}></td><td class="small">${fmtDate(r.scannedAt || 0)}${r.source === 'manual' ? ' <span class="badge">гараар</span>' : ''}</td>${st.exam ? '' : `<td class="small">${esc(x ? x.name : r.examId)}</td>`}
        <td>${esc(clsOf(r))}</td><td class="code">${esc(r.code)}</td><td>${s ? esc(s.last + ' ' + s.first) : '<span style="color:var(--warn)">бүртгэлгүй код</span>'}</td><td class="c">${r.variant}</td>
        <td class="c">${(bl => bl.length ? `<span class="badge blk" title="Хоосон: ${bl.join(', ')}-р даалгавар">○ ${bl.length}</span>` : '<span class="mut small">–</span>')(x && r.variant ? blankItems(DB.variantQuestions(x, r.variant - 1), r.answers) : [])}</td>
        <td class="num">${g.details && g.details.some(d => d.pending) ? '<span class="badge mid" title="Задгай оноо оруулаагүй">✍</span> ' : ''}<b>${fmtNum(g.score)}</b>/${fmtNum(g.max)}</td><td class="num">${fmtNum(g.max ? g.score / g.max * 100 : 0)}%</td>
        <td class="num"><button class="btn sm" data-edit="${esc(k)}">Засах</button></td></tr>`; }).join('')}</table></div>` : '<div class="card empty">Үр дүн олдсонгүй</div>';
  }
  const bar = () => { $('#rxBar').hidden = !st.sel.size; $('#rxCnt').textContent = st.sel.size + ' үр дүн сонгосон'; };
  bar();
  $('#rxTree').onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.s != null) { st.open = st.open === b.dataset.s ? null : b.dataset.s; App.refresh(); return; }
    if (b.dataset.e != null) { st.exam = b.dataset.e; st.cls = ''; st.sel.clear(); if (!st.exam) { st.tab = 'done'; st.open = null; } App.refresh(); }
  };
  $('#rxC').onchange = ev => { st.cls = ev.target.value; App.refresh(); };
  let tm; $('#rxQ').oninput = ev => { clearTimeout(tm); tm = setTimeout(() => { st.q = ev.target.value; App.refresh(); setTimeout(() => { const i = $('#rxQ'); if (i) { i.focus(); i.setSelectionRange(99, 99); } }); }, 350); };
  $('#rxT').onclick = ev => { const b = ev.target.closest('button[data-t]'); if (!b || b.disabled) return; st.tab = b.dataset.t; App.refresh(); };
  $('#rxMan').onclick = () => manualEntry();
  $('#rxXls').onclick = () => {
    if (!rs.length) return toast('Үр дүн алга', 'warn');
    XLS.writeSheets([['Үр дүн', rs.map(r => { const s = DB.studentByCode(r.code), x = DB.exam(r.examId); const g = x && r.variant ? gradeAnswers(DB.variantQuestions(x, r.variant - 1), r.answers) : { score: 0, max: 0 };
      return { 'Огноо': fmtDate(r.scannedAt || 0), 'Шалгалт': x ? x.name : r.examId, 'Анги': clsOf(r), 'Код': r.code, 'Овог нэр': s ? s.last + ' ' + s.first : '', 'Хувилбар': r.variant, 'Хоосон': x && r.variant ? blankItems(DB.variantQuestions(x, r.variant - 1), r.answers).length : '', 'Оноо': g.score, 'Боломжит': g.max, '%': round1(g.max ? g.score / g.max * 100 : 0) }; })]], 'ur_dun.xlsx');
  };
  body.onclick = ev => {
    const t = ev.target;
    if (t.id === 'rxAll') { rs.forEach(r => t.checked ? st.sel.add(r.examId + '|' + r.code) : st.sel.delete(r.examId + '|' + r.code)); $$('input[data-k]', body).forEach(x => x.checked = t.checked); bar(); return; }
    if (t.dataset.k) { t.checked ? st.sel.add(t.dataset.k) : st.sel.delete(t.dataset.k); bar(); return; }
    if (t.dataset.edit) { const r = DB.data.results.find(x => x.examId + '|' + x.code === t.dataset.edit); if (r) editResult(r); return; }
    if (t.dataset.man) return manualEntry(st.exam, t.dataset.man);
    if (t.closest('input,button,a')) return;
    const tr = t.closest('tr[data-open]');
    if (tr) { const r = DB.data.results.find(x => x.examId + '|' + x.code === tr.dataset.open); if (r) openResult(r); }
  };
  $('#rxNone').onclick = () => { st.sel.clear(); App.refresh(); };
  $('#rxDel').onclick = () => {
    if (!confirmBox(`${st.sel.size} үр дүнг устгах уу? Буцаах боломжгүй.`)) return;
    DB.data.results = DB.data.results.filter(r => !st.sel.has(r.examId + '|' + r.code)); st.sel.clear(); DB.save(); App.refresh();
  };
};

/* Хадгалсан үр дүнг цонхонд засах */
function editResult(r) {
  const e = DB.exam(r.examId); if (!e) return toast('Шалгалт олдсонгүй', 'err');
  const m = modal('<div id="resBox"></div>', { wide: true, onClose: () => App.refresh() });
  showScanResult({ ok: true, manual: true, exam: e, variant: r.variant, qr: { examId: e.id, variant: r.variant, code: r.code }, code: r.code,
    origCode: r.code, questions: r.variant ? DB.variantQuestions(e, r.variant - 1) : null, answers: [...r.answers] }, () => m.close());
}

/* ============================================================ СУРАГЧИД */
Pages.students = v => {
  const st = App.state;
  const classes = DB.classes();
  const cur = st.cls && classes.includes(st.cls) ? st.cls : '';
  const list = DB.data.students.filter(s => !cur || s.cls === cur).sort((a, b) => byClass(a.cls, b.cls) || byName(a, b));
  v.innerHTML = `
  ${pageHead('Сурагчид', `${DB.data.students.length} сурагч · ${classes.length} анги`, `
      <label class="btn pri">📥 Excel оруулах<input type="file" id="stFile" accept=".xls,.xlsx,.csv" hidden></label>
      <button class="btn" id="stAdd">+ Нэмэх</button>
      <button class="btn" id="stSeq" title="Анги бүрт дараалалтай код">🔢 Код дараалуулах</button>
      <button class="btn" id="stExport">📤 Excel гаргах</button>
      <a class="btn" href="templates/suragchid_zagvar.xlsx" download>Загвар</a>`)}
  <div class="card">
    <div class="row"><select id="stCls">${App.classOptions(cur, 'Бүх анги')}</select>
    <p class="mut" style="margin:0;flex:1;min-width:260px">Excel: хуудас бүрийн нэр = ангийн нэр (жишээ: <b>10А</b>), баганууд <b>Овог, Нэр</b> (заавал биш: <b>Код</b>, <b>Анги</b>).
    Код байхгүй (эсвэл 4 оронтой тоо биш) бол давтагдашгүй <b>4 оронтой тоон</b> код (1000–9999) автоматаар олгоно. Хариултын хуудсанд зөвхөн код гарч, нэр нууц хадгалагдана. Хоосон хуудсан дээр сурагч кодоо 4 нүдэнд гараар бичнэ.</p></div>
  </div>
  ${(() => { const pre = DB.data.settings.codePrefix || {}; const cs = DB.classes().filter(c => pre[c]); return cs.length ? `<details class="card" style="padding:10px 14px"><summary class="small"><b>Кодын эхний 2 орон = анги</b> (дэлгэрэнгүй)</summary><div class="chips">${cs.map(c => `<span class="chip"><b>${esc(pre[c])}</b>xx → ${esc(c)}</span>`).join('')}</div></details>` : ''; })()}
  ${(() => { const bad = DB.data.students.filter(s => !DB.isCode(s.code)).length; return bad ? `<div class="note" style="margin-bottom:12px">${bad} сурагч хуучин (4 оронтой тоо биш) кодтой байна. <button class="btn sm pri" id="stConv">Бүгдийг 4 оронтой тоон код болгох</button></div>` : ''; })()}
  ${cur ? `<div class="row" style="margin-bottom:10px">
    <b>${esc(cur)}</b><span class="mut">${list.length} сурагч</span><div class="grow"></div>
    <button class="btn sm" id="stCodes">🖨 Кодын хуудас хэвлэх</button>
    <button class="btn sm" id="stRegen">🔄 Кодыг шинээр олгох</button>
    <button class="btn sm bad" id="stDelCls">Ангийг устгах</button></div>` : ''}
  ${list.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>№</th><th>Анги</th><th>Овог</th><th>Нэр</th><th>Код (шифр)</th><th class="c">Үр дүн</th><th></th></tr></thead><tbody>
    ${list.map((s, i) => `<tr data-id="${s.id}"><td>${i + 1}</td><td>${esc(s.cls)}</td><td>${esc(s.last)}</td><td>${esc(s.first)}</td>
      <td class="code">${esc(s.code)}</td><td class="c">${DB.data.results.filter(r => r.code === s.code).length || ''}</td>
      <td class="num"><button class="btn sm" data-a="edit">Засах</button> <button class="btn sm bad" data-a="del">×</button></td></tr>`).join('')}
  </tbody></table></div>` : `<div class="card empty">Сурагч алга. Excel файлаар оруулна уу.</div>`}`;

  $('#stCls').onchange = e => { st.cls = e.target.value; App.refresh(); };
  $('#stFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { importStudentsFlow(await XLS.importStudents(f)); } catch (err) { toast('Файл уншихад алдаа: ' + esc(err.message), 'err'); }
    e.target.value = '';
  };
  $('#stExport').onclick = () => XLS.exportStudents(DB.data.students.filter(s => !cur || s.cls === cur));
  $('#stAdd').onclick = () => editStudent(null, cur);
  $('#stSeq').onclick = () => {
    if (!DB.data.students.length) return;
    if (!confirmBox('Бүх сурагчид анги бүрээр дараалалтай код олгох уу?\n(1А = 10xx, 1Б = 11xx … Үр дүнгүүд шинэ кодод шилжинэ. Өмнө хэвлэсэн кодтой хуудас/жагсаалт хүчингүй болно.)')) return;
    try { const r = DB.assignSequentialCodes(); DB.save(); toast(r.changed + ' сурагчийн код шинэчлэгдлээ'); App.refresh(); } catch (e) { toast(esc(e.message), 'err'); }
  };
  if ($('#stConv')) $('#stConv').onclick = () => {
    if (!confirmBox('Хуучин кодуудыг 4 оронтой тоон кодоор солих уу? Хуучин кодоор хэвлэсэн хуудас тохирохгүй болно. Үр дүнгүүд шинэ кодод шилжинэ.')) return;
    DB.data.students.filter(s => !DB.isCode(s.code)).forEach(s => {
      const old = s.code; s.code = DB.newCode();
      DB.data.results.filter(r => r.code === old).forEach(r => r.code = s.code);
    });
    DB.save(); toast('Кодууд шинэчлэгдлээ'); App.refresh();
  };
  if (cur) {
    $('#stCodes').onclick = () => { App.state.print = { mode: 'codes', cls: cur }; App.go('print'); };
    $('#stRegen').onclick = () => {
      if (!confirmBox(`${cur} ангийн бүх сурагчийн кодыг шинэчлэх үү? Хуучин кодоор хэвлэсэн хуудас тохирохгүй болно.`)) return;
      DB.data.students.filter(s => s.cls === cur).forEach(s => {
        const old = s.code; s.code = 'tmp'; s.code = DB.newCode();
        DB.data.results.filter(r => r.code === old).forEach(r => r.code = s.code);
      });
      DB.save(); App.refresh();
    };
    $('#stDelCls').onclick = () => {
      if (!confirmBox(`${cur} ангийн ${list.length} сурагчийг устгах уу? (Үр дүн устахгүй)`)) return;
      DB.data.students = DB.data.students.filter(s => s.cls !== cur); DB.save(); st.cls = ''; App.refresh();
    };
  }
  $$('tbody tr', v).forEach(tr => tr.addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    const s = DB.data.students.find(x => x.id === tr.dataset.id);
    if (a === 'edit') editStudent(s);
    if (a === 'del' && confirmBox(`${s.last} ${s.first}-г устгах уу?`)) { DB.data.students = DB.data.students.filter(x => x !== s); DB.save(); App.refresh(); }
  }));
};

function importStudentsFlow(rows) {
  if (!rows.length) return toast('Файлд сурагч олдсонгүй', 'warn');
  const byCls = {};
  rows.forEach(r => (byCls[r.cls] = byCls[r.cls] || []).push(r));
  const clsList = Object.keys(byCls).sort(byClass);
  const old = DB.data.students.length;
  const m = modal(`<h2>Сурагч импортлох</h2>
    <p><b>${rows.length}</b> сурагч, <b>${clsList.length}</b> анги: <span class="mut small">${clsList.map(c => `${esc(c)} (${byCls[c].length})`).join(', ')}</span></p>
    <div class="f" style="margin:12px 0"><span>Хуучин сурагчдыг яах вэ? (одоо ${old})</span>
      <label class="chk"><input type="radio" name="imMode" value="all" ${old ? 'checked' : ''}> <b>Бүх хуучин сурагчийг хасаж, энэ файлаар солих</b></label>
      <label class="chk"><input type="radio" name="imMode" value="cls"> Зөвхөн файлд байгаа ангиудыг солих</label>
      <label class="chk"><input type="radio" name="imMode" value="add" ${old ? '' : 'checked'}> Нэмэх (давхцсан нэрийг хэвээр үлдээнэ)</label></div>
    <label class="chk"><input type="checkbox" id="imSeq" checked> Кодыг <b>анги бүрт дараалалтай</b> олгох (эхний 2 орон = анги, сүүлийн 2 = жагсаалтын дугаар)</label>
    <p class="mut small">Ижил анги, овог, нэртэй сурагчийн өмнөх шалгалтын үр дүн шинэ кодод нь шилжинэ.</p>
    <div class="row end"><button class="btn pri" id="imGo">Импортлох</button></div>`);
  $('#imGo', m.el).onclick = () => {
    const mode = $('input[name=imMode]:checked', m.el).value, seq = $('#imSeq', m.el).checked;
    const key = s => s.cls + '|' + s.last + '|' + s.first;
    const prev = new Map(DB.data.students.map(s => [key(s), s.code]));
    if (mode === 'all') DB.data.students = [];
    if (mode === 'cls') DB.data.students = DB.data.students.filter(s => !byCls[s.cls]);
    let add = 0, keep = 0;
    for (const c of clsList) for (const r of byCls[c]) {
      const ex = DB.data.students.find(s => s.cls === c && s.last === r.last && s.first === r.first);
      if (ex) { keep++; continue; }
      const st = DB.addStudent(c, r.last, r.first, seq ? '' : r.code);
      // өмнөх кодыг хадгалж, үр дүнг дараа нь шилжүүлэхийн тулд
      const pc = prev.get(key(st));
      if (pc && !seq && !DB.isCode(r.code)) { if (!DB.data.students.some(x => x !== st && x.code === pc)) st.code = pc; }
      else if (pc && pc !== st.code) DB.data.results.filter(x => x.code === pc).forEach(x => x.code = st.code);
      add++;
    }
    let info = '';
    if (seq) { const res = DB.assignSequentialCodes(); info = ' · кодыг дараалалтай олгов'; }
    DB.save(); m.close();
    toast(`${add} сурагч орлоо${keep ? `, ${keep} хэвээр` : ''}${info}`, 'ok', 5000);
    App.state.cls = ''; App.refresh();
  };
}

function editStudent(s, cls) {
  const m = modal(`<h2>${s ? 'Сурагч засах' : 'Сурагч нэмэх'}</h2>
    <div class="row"><label class="f">Анги<input type="text" id="esC" value="${esc(s ? s.cls : cls || '')}" list="clsList"></label>
    <label class="f">Овог<input type="text" id="esL" value="${esc(s ? s.last : '')}"></label>
    <label class="f">Нэр<input type="text" id="esF" value="${esc(s ? s.first : '')}"></label>
    <label class="f">Код<input type="text" id="esK" value="${esc(s ? s.code : '')}" placeholder="автомат" style="width:100px"></label></div>
    <datalist id="clsList">${DB.classes().map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
    <div class="row end" style="margin-top:14px"><button class="btn pri" id="esOk">Хадгалах</button></div>`);
  $('#esOk', m.el).onclick = () => {
    const c = $('#esC', m.el).value.trim(), l = $('#esL', m.el).value, f = $('#esF', m.el).value, k = $('#esK', m.el).value.trim();
    if (!c || !f) return toast('Анги, нэрийг бөглөнө үү', 'warn');
    if (k && !DB.isCode(k)) return toast('Код 1000–9999 хоорондох 4 оронтой тоо байна', 'warn');
    if (s) {
      if (k && k !== s.code) {
        if (DB.studentByCode(k)) return toast('Ийм код өөр сурагчид байна', 'err');
        DB.data.results.filter(r => r.code === s.code).forEach(r => r.code = k);
        s.code = k;
      }
      Object.assign(s, { cls: c, last: l.trim(), first: f.trim() });
    } else DB.addStudent(c, l, f, k);
    DB.save(); m.close(); App.refresh();
  };
}

/* ============================================================ АСУУЛТЫН САН */
function qPreview(q, withAns = true) {
  const opts = q.type === 'mc' ? `<div class="opts">${q.options.map((o, k) => `<span class="${withAns && LETTERS[k] === q.answer ? 'ok' : ''}">${optL(q, k)}. ${o}</span>`).join('')}</div>`
    : (withAns ? `<div class="opts"><span class="ok">${q.type === 'open' ? 'Хариу, оноо өгөх заавар' : 'Хариулт'}: ${esc(q.answer)}</span></div>` : '');
  return `<div class="qc-main"><div class="meta"><span class="badge ${q.type}">${TYPE_NAME[q.type] || q.type}</span><span class="badge">${esc(qSubject(q))}</span>
    <span class="badge">${esc(q.grade)}-р анги</span><span class="badge">${esc(q.topic)}</span><span class="badge">${fmtNum(+q.points)} оноо</span>
    ${q.variant ? `<span class="badge">Хув. ${q.variant}</span>` : ''}<span class="mut small">${esc(q.id)}</span></div>
    <div>${q.type === 'fill' ? renderBlanks(q.text) : q.text}</div>${opts}</div>
    ${q.image ? `<img src="${esc(q.image)}" alt="">` : ''}`;
}

Pages.bank = v => {
  const st = App.state.bank = App.state.bank || { grade: '', topic: '', type: '', text: '', limit: 60 };
  const all = DB.data.questions.filter(q => !App.subject || qSubject(q) === App.subject);
  const list = all.filter(q => (!st.grade || q.grade == st.grade) && (!st.topic || q.topic === st.topic) && (!st.type || q.type === st.type) &&
    (!st.text || (q.text + ' ' + q.options.join(' ') + ' ' + q.id).toLowerCase().includes(st.text.toLowerCase())));
  const grades = [...new Set(all.map(q => q.grade))].filter(Boolean).sort((a, b) => a - b);
  v.innerHTML = `
  ${pageHead('Асуултын сан', `${all.length} асуулт · шүүлтүүрт ${list.length}`, `
      <button class="btn pri" id="qAdd">+ Асуулт нэмэх</button>
      <label class="btn">📥 Excel оруулах<input type="file" id="qFile" accept=".xls,.xlsx" hidden></label>
      <button class="btn" id="qExport">📤 Excel гаргах</button>
      <a class="btn" href="templates/asuult_zagvar.xlsx" download>Загвар</a>`)}
  <div class="card">
    <div class="filters">
      <select id="fG"><option value="">Бүх анги</option>${grades.map(g => `<option ${g == st.grade ? 'selected' : ''} value="${g}">${g}-р анги</option>`).join('')}</select>
      <select id="fT"><option value="">Бүх сэдэв</option>${DB.topics(st.grade).map(t => `<option ${t === st.topic ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select id="fY"><option value="">Бүх төрөл</option><option value="mc" ${st.type === 'mc' ? 'selected' : ''}>Сонгох</option><option value="fill" ${st.type === 'fill' ? 'selected' : ''}>Нөхөх</option><option value="open" ${st.type === 'open' ? 'selected' : ''}>Задгай</option></select>
      <input type="search" id="fS" placeholder="Хайх..." value="${esc(st.text)}" class="grow">
    </div>
  </div>
  <div id="qList">${list.slice(0, st.limit).map(q => `<div class="qcard" data-id="${esc(q.id)}">${qPreview(q)}
    <div class="qc-act"><button class="btn sm" data-a="edit">Засах</button><button class="btn sm bad" data-a="del">Устгах</button></div></div>`).join('') || '<div class="card empty">Асуулт олдсонгүй</div>'}</div>
  ${list.length > st.limit ? `<div class="row" style="justify-content:center"><button class="btn" id="qMore">Цааш харах (${list.length - st.limit})</button></div>` : ''}`;
  $('#fG').onchange = e => { st.grade = e.target.value; st.topic = ''; App.refresh(); };
  $('#fT').onchange = e => { st.topic = e.target.value; App.refresh(); };
  $('#fY').onchange = e => { st.type = e.target.value; App.refresh(); };
  let tm; $('#fS').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { st.text = e.target.value; App.refresh(); setTimeout(() => { const i = $('#fS'); i.focus(); i.setSelectionRange(99, 99); }); }, 350); };
  if ($('#qMore')) $('#qMore').onclick = () => { st.limit += 100; App.refresh(); };
  $('#qExport').onclick = () => XLS.exportQuestions(list);
  $('#qAdd').onclick = () => editQuestion(null);
  $('#qFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { importQuestionsFlow(await XLS.importQuestions(f), f.name); } catch (err) { toast('Алдаа: ' + esc(err.message), 'err'); }
    e.target.value = '';
  };
  $('#qList').addEventListener('click', e => {
    const a = e.target.dataset.a; if (!a) return;
    const q = DB.q(e.target.closest('.qcard').dataset.id);
    if (a === 'edit') editQuestion(q);
    if (a === 'del') {
      const used = DB.data.exams.filter(x => x.variants.some(vv => vv.includes(q.id)));
      if (!confirmBox(used.length ? `Энэ асуулт ${used.map(x => x.name).join(', ')} шалгалтад орсон байна. Устгах уу?` : 'Асуултыг устгах уу?')) return;
      DB.data.questions = DB.data.questions.filter(x => x !== q);
      used.forEach(x => x.variants = x.variants.map(vv => vv.filter(id => id !== q.id)));
      DB.save(); App.refresh();
    }
  });
};

function importQuestionsFlow(res, fname) {
  const { questions, errors } = res;
  const hasVar = questions.some(q => q.variant);
  const m = modal(`<h2>Асуулт импортлох</h2>
    <p><b>${questions.length}</b> асуулт уншигдлаа (${questions.filter(q => q.type === 'mc').length} сонгох, ${questions.filter(q => q.type === 'fill').length} нөхөх).</p>
    ${errors.length ? `<div class="note"><b>${errors.length} мөр алгасагдсан:</b><br>${errors.slice(0, 12).map(esc).join('<br>')}${errors.length > 12 ? '<br>...' : ''}</div>` : ''}
    ${hasVar ? `<p><label class="chk"><input type="checkbox" id="mkEx" checked> "Хувилбар" баганаар шалгалт үүсгэх</label></p>
      <label class="f">Шалгалтын нэр<input type="text" id="exName" value="${esc(fname.replace(/\.xlsx?$/i, ''))}"></label>` : ''}
    <div class="row end" style="margin-top:14px"><button class="btn pri" id="qiGo" ${questions.length ? '' : 'disabled'}>Сан руу нэмэх</button></div>`);
  $('#qiGo', m.el).onclick = () => {
    DB.data.questions.push(...questions);
    if (hasVar && $('#mkEx', m.el).checked) {
      const vs = [...new Set(questions.filter(q => q.variant).map(q => q.variant))].sort((a, b) => a - b);
      const ex = { id: 'ex' + uid(5), name: $('#exName', m.el).value || 'Шинэ шалгалт', grade: questions[0].grade, duration: 40,
        variants: vs.map(vn => questions.filter(q => q.variant === vn).sort((a, b) => (a.order || 0) - (b.order || 0)).map(q => q.id)), created: Date.now() };
      DB.data.exams.push(ex);
      toast(`"${esc(ex.name)}" шалгалт ${vs.length} хувилбартай үүслээ`);
    }
    DB.save(); m.close(); toast(questions.length + ' асуулт нэмэгдлээ'); App.refresh();
  };
}

function editQuestion(q, onSave) {
  const isNew = !q;
  q = q ? JSON.parse(JSON.stringify(q)) : { id: 'u-' + uid(6), grade: App.state.bank && App.state.bank.grade || 10, topic: '', type: 'mc', text: '', options: ['', '', '', '', ''], answer: 'A', points: 1, image: '' };
  const m = modal(`<h2>${isNew ? 'Шинэ асуулт' : 'Асуулт засах'}</h2>
    <div class="row">
      <label class="f">Анги<input type="number" id="eG" value="${esc(q.grade)}" style="width:80px"></label>
      <label class="f grow">Сэдэв<input type="text" id="eT" value="${esc(q.topic)}" list="tpl"></label>
      <label class="f">Төрөл<select id="eY"><option value="mc">Сонгох</option><option value="fill" ${q.type === 'fill' ? 'selected' : ''}>Нөхөх</option></select></label>
      <label class="f">Оноо<input type="number" step="0.5" id="eP" value="${esc(q.points)}" style="width:80px"></label>
    </div>
    <datalist id="tpl">${DB.topics().map(t => `<option>${esc(t)}</option>`).join('')}</datalist>
    <label class="f" style="margin-top:8px">Асуулт (HTML: &lt;sup&gt;2&lt;/sup&gt;, &lt;sub&gt;1&lt;/sub&gt;, &lt;br&gt;; нөхөх нүд: [ab])<textarea id="eX">${esc(q.text)}</textarea></label>
    <div id="eOpts" class="row" style="margin-top:8px"></div>
    <div class="row" style="margin-top:8px">
      <label class="f grow">Зураг (холбоос)<input type="text" id="eI" value="${esc((q.image || '').startsWith('data:') ? '' : q.image)}" placeholder="images/... эсвэл https://..."></label>
      <label class="btn sm">🖼 Файлаас<input type="file" id="eIF" accept="image/*" hidden></label>
      <button class="btn sm bad" id="eIX">Зураг хасах</button>
    </div>
    <h3>Урьдчилан харах</h3><div class="qcard" id="ePrev"></div>
    <div class="row end"><button class="btn pri" id="eOk">Хадгалах</button></div>`, { wide: true });
  const E = s => $(s, m.el);
  const drawOpts = () => {
    if (E('#eY').value === 'mc') {
      E('#eOpts').innerHTML = LETTERS.split('').map((L, k) => `<label class="f" style="flex:1;min-width:120px"><span><input type="radio" name="eA" value="${L}" ${q.answer === L ? 'checked' : ''}> ${L} ${q.answer === L ? '(зөв)' : ''}</span><input type="text" data-k="${k}" value="${esc(q.options[k] || '')}"></label>`).join('');
    } else {
      E('#eOpts').innerHTML = `<label class="f">Хариулт — бүлгүүдийг таслалаар (жишээ: 60,126)<input type="text" id="eAns" value="${esc(q.type === 'fill' ? q.answer : '')}"></label>
        <span class="mut small">Текстэнд нүд бүрийг <b>[ab]</b>, <b>[cde]</b> гэж бичнэ. Үсэг бүр нэг цифр.</span>`;
    }
  };
  const collect = () => {
    q.grade = +E('#eG').value || ''; q.topic = E('#eT').value.trim() || 'Бусад'; q.type = E('#eY').value; q.points = +E('#eP').value || 1; q.text = E('#eX').value;
    if (E('#eI').value.trim()) q.image = E('#eI').value.trim();
    if (q.type === 'mc') {
      q.options = $$('input[data-k]', m.el).map(i => i.value.trim());
      while (q.options.length && !q.options[q.options.length - 1]) q.options.pop();
      const r = $('input[name=eA]:checked', m.el); q.answer = r ? r.value : 'A';
    } else { q.options = []; q.answer = (E('#eAns') ? E('#eAns').value : '').replace(/\s/g, ''); }
  };
  const prev = () => { collect(); E('#ePrev').innerHTML = qPreview(q); };
  drawOpts(); prev();
  E('#eY').onchange = () => { collect(); if (q.type === 'fill' && !/^[\d,]+$/.test(q.answer)) q.answer = ''; drawOpts(); prev(); };
  m.el.addEventListener('input', prev);
  m.el.addEventListener('change', e => { if (e.target.name === 'eA') { collect(); drawOpts(); prev(); } });
  E('#eIX').onclick = () => { q.image = ''; E('#eI').value = ''; prev(); };
  E('#eIF').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 700 / Math.max(im.width, im.height));
      const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      q.image = c.toDataURL('image/jpeg', 0.82); E('#eI').value = ''; prev();
    };
    im.src = URL.createObjectURL(f);
  };
  E('#eOk').onclick = () => {
    collect();
    if (!q.text.trim()) return toast('Асуултын текст хоосон байна', 'warn');
    if (q.type === 'mc') {
      if (q.options.length < 2) return toast('Дор хаяж 2 хувилбар оруулна уу', 'warn');
      if (LETTERS.indexOf(q.answer) >= q.options.length) return toast('Зөв хариулт хоосон хувилбар дээр байна', 'warn');
    } else {
      const gs = q.answer.split(',').filter(Boolean);
      if (!gs.length || gs.some(g => !/^\d+$/.test(g))) return toast('Нөхөх хариулт зөвхөн цифр, таслалаас бүрдэнэ', 'warn');
      const bl = (q.text.match(/\[([a-zA-Z]+)\]/g) || []).map(s => s.length - 2);
      if (bl.length !== gs.length || bl.some((n, i) => n !== gs[i].length)) return toast('[ab] нүднүүдийн тоо хариултын цифрийн тоотой таарахгүй', 'warn');
    }
    const i = DB.data.questions.findIndex(x => x.id === q.id);
    if (i >= 0) DB.data.questions[i] = q; else DB.data.questions.push(q);
    DB.save(); m.close(); toast('Хадгаллаа');
    onSave ? onSave(q) : App.refresh();
  };
}

/* ============================================================ ШАЛГАЛТ */
Pages.exams = (v, arg) => {
  if (arg) return examEditor(v, arg);
  const sel = App.state.exSel = App.state.exSel || new Set();
  [...sel].forEach(id => { if (!DB.exam(id)) sel.delete(id); });
  v.innerHTML = pageHead('Шалгалтууд', 'Шалгалт бүр олон хувилбартай. Засах, хэвлэх, уншуулах, анализ — бүгд эндээс. Хуучин шалгалтуудыг чагталж олноор нь устгаж болно.',
    '<button class="btn pri" id="exNew">+ Шинэ шалгалт</button>' + (DB.data.exams.length ? '<label class="pill"><input type="checkbox" id="exAll"> Бүгдийг сонгох</label>' : '')) + `
  ${App.exams().map(e => {
    const qs = DB.variantQuestions(e, 0);
    const max = qs.reduce((a, q) => a + +q.points, 0);
    const nr = DB.data.results.filter(r => r.examId === e.id).length;
    const last = Math.max(0, ...DB.data.results.filter(r => r.examId === e.id).map(r => r.scannedAt || 0));
    return `<div class="card ${sel.has(e.id) ? 'ex-sel' : ''}" data-id="${esc(e.id)}"><div class="row">
      <input type="checkbox" class="ex-chk" data-chk="${esc(e.id)}" ${sel.has(e.id) ? 'checked' : ''} title="Сонгох">
      <div class="grow"><span class="badge">${esc(e.subject || 'Физик')}</span> <b style="font-size:16px">${esc(e.name)}</b> ${e.builtin ? '<span class="badge">бэлэн</span>' : ''}<br>
      <span class="mut">${e.grade ? e.grade + '-р анги · ' : ''}${e.variants.length} хувилбар · ${e.variants.map(x => x.length).join('/')} даалгавар ·
      ${qs.filter(q => q.type === 'mc').length} сонгох + ${qs.filter(q => q.type === 'fill').length} нөхөх · ${fmtNum(max)} оноо · ${e.duration || 40} мин · ${nr} үр дүн${last ? ' · сүүлд ' + fmtDate(last).slice(0, 10) : ''}${e.created ? ' · үүсгэсэн ' + fmtDate(e.created).slice(0, 10) : ''}</span></div>
      <button class="btn sm" data-a="edit">Засах</button><button class="btn sm" data-a="print">🖨 Хэвлэх</button>
      <button class="btn sm" data-a="scan">📷 Уншуулах</button><button class="btn sm" data-a="ana">📊 Анализ</button>
      <button class="btn sm" data-a="copy">Хуулбар</button>${nr ? '<button class="btn sm" data-a="clr">🧹 Үр дүн</button>' : ''}<button class="btn sm bad" data-a="del">Устгах</button></div></div>`;
  }).join('') || '<div class="card empty">Шалгалт алга</div>'}
  <div class="actionbar" id="exBar" ${sel.size ? '' : 'hidden'}>
    <b id="exCnt">${sel.size} шалгалт сонгосон</b>
    <button class="btn" id="exClrRes">🧹 Ангиар үр дүн цэвэрлэх</button>
    <button class="btn bad" id="exDelSel">🗑 Сонгосныг устгах</button>
    <button class="btn" id="exCancel">Болих</button>
  </div>`;
  const upd = () => {
    $('#exBar').hidden = !sel.size; $('#exCnt').textContent = `${sel.size} шалгалт сонгосон`;
    $$('.card[data-id]', v).forEach(c => c.classList.toggle('ex-sel', sel.has(c.dataset.id)));
    if ($('#exAll')) $('#exAll').checked = sel.size === DB.data.exams.length;
  };
  if ($('#exAll')) { $('#exAll').checked = sel.size && sel.size === DB.data.exams.length; $('#exAll').onchange = ev => { DB.data.exams.forEach(e => ev.target.checked ? sel.add(e.id) : sel.delete(e.id)); $$('.ex-chk', v).forEach(c => c.checked = ev.target.checked); upd(); }; }
  $$('.ex-chk', v).forEach(c => c.onchange = () => { c.checked ? sel.add(c.dataset.chk) : sel.delete(c.dataset.chk); upd(); });
  $('#exCancel').onclick = () => { sel.clear(); $$('.ex-chk', v).forEach(c => c.checked = false); upd(); };
  $('#exClrRes').onclick = () => clearResults([...sel], () => App.refresh());
  $('#exDelSel').onclick = () => deleteExams([...sel], () => { sel.clear(); App.refresh(); });
  $('#exNew').onclick = () => {
    const e = { id: 'ex' + uid(5), name: 'Шинэ шалгалт', subject: App.subject || 'Физик', grade: 10, duration: 40, variants: [[], [], [], []], created: Date.now() };
    DB.data.exams.push(e); DB.save(); App.go('exams', e.id);
  };
  $$('.card[data-id]', v).forEach(c => c.addEventListener('click', ev => {
    const a = ev.target.dataset.a; if (!a) return;
    const e = DB.exam(c.dataset.id);
    if (a === 'edit') App.go('exams', e.id);
    if (a === 'print') { App.state.print = { exam: e.id }; App.go('print'); }
    if (a === 'scan') { App.state.scanExam = e.id; App.go('scan'); }
    if (a === 'ana') { App.state.ana = { exam: e.id }; App.go('analysis'); }
    if (a === 'copy') {
      const n = JSON.parse(JSON.stringify(e)); n.id = 'ex' + uid(5); n.name += ' (хуулбар)'; delete n.builtin;
      DB.data.exams.push(n); DB.save(); App.refresh();
    }
    if (a === 'clr') clearResults([e.id], () => App.refresh());
    if (a === 'del') deleteExams([e.id], () => { App.state.exSel && App.state.exSel.delete(e.id); App.refresh(); });
  }));
};

/* Шалгалтыг үлдээгээд, сонгосон ангиудын үр дүнг устгах */
function clearResults(ids, done) {
  const exams = ids.map(id => DB.exam(id)).filter(Boolean);
  const clsOf = r => { const s = DB.studentByCode(r.code); return s ? s.cls : (r.cls || 'Тодорхойгүй'); };
  const res = DB.data.results.filter(r => ids.includes(r.examId));
  if (!res.length) return toast('Үр дүн алга', 'warn');
  const byCls = {};
  res.forEach(r => { const c = clsOf(r); byCls[c] = (byCls[c] || 0) + 1; });
  const cls = Object.keys(byCls).sort(byClass);
  const m = modal(`<h2>🧹 Үр дүн цэвэрлэх</h2>
    <p class="mut">${exams.map(e => esc(e.name)).join(', ')} — шалгалт өөрөө үлдэнэ. Аль ангийн үр дүнг устгах вэ?</p>
    <div class="row" style="margin-bottom:8px"><button class="btn sm" id="crAll">Бүгдийг сонгох</button><button class="btn sm" id="crNone">Цэвэрлэх</button></div>
    <div class="ps-grid" id="crList">${cls.map(c => `<label class="pill"><input type="checkbox" data-c="${esc(c)}"> <b>${esc(c)}</b> <span class="mut">${byCls[c]} үр дүн</span></label>`).join('')}</div>
    <div class="note" style="margin-top:12px">Устгахаас өмнө хэрэгтэй бол Анализ → Excel тайлан татаж аваарай. Supabase-д холбогдсон бол бусад төхөөрөмжөөс ч устна. Буцаах боломжгүй.</div>
    <div class="row end" style="margin-top:12px"><span class="mut" id="crCnt">0 үр дүн</span><button class="btn" id="crNo">Болих</button><button class="btn bad" id="crYes" style="border-color:var(--bad)" disabled>Устгах</button></div>`);
  const E = q => $(q, m.el);
  const chosen = () => $$('#crList input:checked', m.el).map(i => i.dataset.c);
  const upd = () => { const n = chosen().reduce((a, c) => a + byCls[c], 0); E('#crCnt').textContent = `${chosen().length} анги · ${n} үр дүн`; E('#crYes').disabled = !n; };
  E('#crList').onchange = upd;
  E('#crAll').onclick = () => { $$('#crList input', m.el).forEach(i => i.checked = true); upd(); };
  E('#crNone').onclick = () => { $$('#crList input', m.el).forEach(i => i.checked = false); upd(); };
  E('#crNo').onclick = m.close;
  E('#crYes').onclick = () => {
    const cs = new Set(chosen());
    const before = DB.data.results.length;
    DB.data.results = DB.data.results.filter(r => !(ids.includes(r.examId) && cs.has(clsOf(r))));
    const n = before - DB.data.results.length;
    DB.save(); m.close(); toast(`${[...cs].join(', ')}: ${n} үр дүн устлаа`); done && done();
  };
  upd();
}

/* Шалгалт устгах: үр дүн хамт устна; хүсвэл зөвхөн эдгээр шалгалтад орсон асуултуудыг сангаас хасна */
function deleteExams(ids, done) {
  const exams = ids.map(id => DB.exam(id)).filter(Boolean);
  if (!exams.length) return;
  const nr = DB.data.results.filter(r => ids.includes(r.examId)).length;
  const otherQ = new Set(DB.data.exams.filter(e => !ids.includes(e.id)).flatMap(e => e.variants.flat()));
  const ownQ = new Set(exams.flatMap(e => e.variants.flat()).filter(q => !otherQ.has(q)));
  const m = modal(`<h2>🗑 Шалгалт устгах</h2>
    <p>${exams.length > 1 ? `<b>${exams.length} шалгалт</b>:` : ''}</p>
    <ul style="margin:0 0 10px;padding-left:20px">${exams.map(e => `<li>${esc(e.name)}</li>`).join('')}</ul>
    ${nr ? `<div class="note">Эдгээр шалгалтын <b>${nr} үр дүн</b> хамт устна. Хэрэгтэй бол эхлээд Анализ → Excel тайлан татаж аваарай.</div>` : '<p class="mut">Үр дүн байхгүй.</p>'}
    ${ownQ.size ? `<p><label class="chk"><input type="checkbox" id="dlQ"> Зөвхөн эдгээр шалгалтад орсон <b>${ownQ.size} асуултыг</b> асуултын сангаас хамт устгах</label></p>` : ''}
    <p class="mut small">Supabase-д холбогдсон бол бусад төхөөрөмжөөс ч устна. Буцаах боломжгүй.</p>
    <div class="row end"><button class="btn" id="dlNo">Болих</button><button class="btn bad" id="dlYes" style="border-color:var(--bad)">Устгах</button></div>`);
  $('#dlNo', m.el).onclick = m.close;
  $('#dlYes', m.el).onclick = () => {
    const delQ = $('#dlQ', m.el) && $('#dlQ', m.el).checked;
    DB.data.exams = DB.data.exams.filter(e => !ids.includes(e.id));
    DB.data.results = DB.data.results.filter(r => !ids.includes(r.examId));
    if (delQ) DB.data.questions = DB.data.questions.filter(q => !ownQ.has(q.id));
    DB.save(); m.close();
    toast(`${exams.length} шалгалт устлаа${nr ? `, ${nr} үр дүн` : ''}${delQ ? `, ${ownQ.size} асуулт` : ''}`);
    done && done();
  };
}

function examEditor(v, id) {
  const e = DB.exam(id);
  if (!e) return App.go('exams');
  const st = App.state.ed = App.state.ed && App.state.ed.id === id ? App.state.ed : { id, vi: 0 };
  const vi = Math.min(st.vi, e.variants.length - 1);
  const qs = DB.variantQuestions(e, vi);
  const L = examStructure(e) ? sheetLayout(null, e, null, true) : sheetLayout(qs, e);
  const nr = DB.data.results.filter(r => r.examId === e.id).length;
  v.innerHTML = `<div class="row"><button class="btn sm" onclick="App.go('exams')">← Буцах</button><h1 style="margin:0">Шалгалт засах</h1></div>
  <div class="card" style="margin-top:12px"><div class="row">
    <label class="f grow">Нэр<input type="text" id="exN" value="${esc(e.name)}"></label>
    <label class="f">Хичээл<input type="text" id="exS" value="${esc(e.subject || 'Физик')}" list="subjList" style="width:130px"></label><datalist id="subjList">${App.subjects().map(s => `<option>${esc(s)}</option>`).join('')}</datalist>
    <label class="f">Анги<input type="number" id="exG" value="${esc(e.grade)}" style="width:80px"></label>
    <label class="f">Хугацаа (мин)<input type="number" id="exD" value="${esc(e.duration || 40)}" style="width:90px"></label>
    <label class="f">Нөхөх даалгаврын хариулт<select id="exF"><option value="write">Цифрээ нүдэнд бичнэ (камер таньна)</option><option value="bubble" ${isWriteMode(e) ? '' : 'selected'}>Цифр бүрийг дугуйгаар будна</option></select></label>
  </div>${nr ? `<p class="note" style="margin-bottom:0">Энэ шалгалтад ${nr} үр дүн байна. Даалгаврын дараалал өөрчилбөл хуучин хэвлэсэн хуудас тохирохгүй болохыг анхаарна уу.</p>` : ''}</div>
  <div class="vtabs">${e.variants.map((x, i) => `<button data-v="${i}" class="${i === vi ? 'on' : ''}">Хувилбар ${i + 1} (${x.length})</button>`).join('')}
    <button data-v="add">+ Хувилбар</button>${e.variants.length > 1 ? '<button data-v="del" class="btn bad">− Энэ хувилбарыг хасах</button>' : ''}</div>
  <div class="card">
    <div class="row"><b>Хувилбар ${vi + 1}</b><span class="mut">${qs.length} даалгавар · ${fmtNum(qs.reduce((a, q) => a + +q.points, 0))} оноо</span>
      ${L.overflow ? '<span class="badge hard">Хариултын хуудсанд багтахгүй байна!</span>' : '<span class="badge easy">Хариултын хуудсанд багтана</span>'}
      <div class="grow"></div>
      <button class="btn sm pri" id="exAdd">+ Сангаас нэмэх</button><button class="btn sm" id="exAuto">⚡ Автоматаар бүрдүүлэх</button>
      <button class="btn sm" id="exCopyV">Бусад хувилбарт бүтцийг хуулах</button></div>
    <div class="sel-list" id="selList" style="margin-top:10px">${qs.map((q, i) => `<div class="si" data-i="${i}"><span class="n">${i + 1}.</span>
      <span class="badge ${q.type}">${q.type === 'mc' ? 'С' : 'Н'}</span><span class="badge">${esc(q.topic)}</span>
      <span class="tx">${esc(q.text.replace(/<[^>]+>/g, ' '))}</span>
      <button class="btn sm" data-a="up">↑</button><button class="btn sm" data-a="down">↓</button><button class="btn sm" data-a="view">Харах</button><button class="btn sm bad" data-a="rm">×</button></div>`).join('') || '<div class="empty">Даалгавар нэмээгүй байна</div>'}</div>
  </div>`;
  const saveHead = () => { e.subject = $('#exS').value.trim() || 'Физик'; e.name = $('#exN').value; e.grade = +$('#exG').value || ''; e.duration = +$('#exD').value || 40; DB.save(); };
  ['#exN', '#exG', '#exD', '#exS'].forEach(s => $(s).onchange = saveHead);
  $('#exF').onchange = ev => {
    if (nr && !confirmBox('Хариултын хуудасны загвар өөрчлөгдөнө. Өмнө хэвлэсэн хуудсууд уншигдахгүй болно. Үргэлжлүүлэх үү?')) { ev.target.value = isWriteMode(e) ? 'write' : 'bubble'; return; }
    e.fillMode = ev.target.value; DB.save(); App.refresh();
  };
  $('.vtabs').onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.v === 'add') { e.variants.push([]); st.vi = e.variants.length - 1; }
    else if (b.dataset.v === 'del') { if (!confirmBox(`Хувилбар ${vi + 1}-ийг хасах уу?`)) return; e.variants.splice(vi, 1); st.vi = 0; }
    else st.vi = +b.dataset.v;
    DB.save(); App.refresh();
  };
  $('#selList').onclick = ev => {
    const a = ev.target.dataset.a; if (!a) return;
    const i = +ev.target.closest('.si').dataset.i, arr = e.variants[vi];
    if (a === 'up' && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    if (a === 'down' && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
    if (a === 'rm') arr.splice(i, 1);
    if (a === 'view') { const q = DB.q(arr[i]); modal(`<div class="qcard">${qPreview(q)}</div><div class="row end"><button class="btn" id="vqE">Засах</button></div>`).el.querySelector('#vqE').onclick = function () { this.closest('.modal-wrap').remove(); editQuestion(q); }; return; }
    DB.save(); App.refresh();
  };
  $('#exAdd').onclick = () => questionPicker(e, vi);
  $('#exAuto').onclick = () => autoBuild(e);
  $('#exCopyV').onclick = () => {
    if (!confirmBox('Бусад хувилбаруудыг энэ хувилбартай ижил сэдэв, төрлийн өөр асуултуудаар дүүргэх үү? (санд хангалттай асуулт байх ёстой)')) return;
    const used = new Set(e.variants.flat());
    for (let k = 0; k < e.variants.length; k++) {
      if (k === vi) continue;
      e.variants[k] = qs.map(q => {
        const c = DB.data.questions.filter(x => x.grade == q.grade && x.topic === q.topic && x.type === q.type && !used.has(x.id) && (q.slot == null || x.slot === q.slot || x.slot == null));
        const pick = c.find(x => x.slot === q.slot) || c[Math.floor(Math.random() * c.length)];
        if (pick) { used.add(pick.id); return pick.id; }
        return q.id;
      });
    }
    DB.save(); App.refresh(); toast('Хувилбарууд бүрдлээ');
  };
}

function questionPicker(e, vi) {
  const st = { grade: e.grade || '', topic: '', type: '', text: '' };
  const m = modal(`<h2>Сангаас нэмэх — Хувилбар ${vi + 1}</h2>
    <div class="row"><select id="pG"><option value="">Бүх анги</option>${[...new Set(DB.data.questions.map(q => q.grade))].filter(Boolean).sort().map(g => `<option ${g == st.grade ? 'selected' : ''}>${g}</option>`).join('')}</select>
    <select id="pT"></select><select id="pY"><option value="">Бүх төрөл</option><option value="mc">Сонгох</option><option value="fill">Нөхөх</option></select>
    <input type="search" id="pS" placeholder="Хайх" class="grow"><button class="btn sm" id="pNew">+ Шинэ асуулт</button></div>
    <div id="pList" style="max-height:60vh;overflow:auto;margin-top:10px"></div>
    <div class="row end" style="margin-top:10px"><span class="mut" id="pCnt"></span><button class="btn pri" id="pOk">Сонгосныг нэмэх</button></div>`, { wide: true });
  const E = s => $(s, m.el);
  const chosen = new Set();
  const draw = () => {
    E('#pT').innerHTML = `<option value="">Бүх сэдэв</option>` + DB.topics(st.grade).map(t => `<option ${t === st.topic ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const inV = new Set(e.variants[vi]);
    const usedElse = new Set(e.variants.filter((_, k) => k !== vi).flat());
    const l = DB.data.questions.filter(q => (!st.grade || q.grade == st.grade) && (!st.topic || q.topic === st.topic) && (!st.type || q.type === st.type) &&
      (!st.text || q.text.toLowerCase().includes(st.text.toLowerCase())) && !inV.has(q.id));
    E('#pList').innerHTML = l.slice(0, 150).map(q => `<label class="qcard" style="cursor:pointer"><input type="checkbox" data-id="${esc(q.id)}" ${chosen.has(q.id) ? 'checked' : ''}>${qPreview(q)}${usedElse.has(q.id) ? '<span class="badge mid">өөр хувилбарт орсон</span>' : ''}</label>`).join('') || '<div class="empty">Олдсонгүй</div>';
    E('#pCnt').textContent = chosen.size + ' сонгосон';
  };
  draw();
  E('#pG').onchange = ev => { st.grade = ev.target.value; st.topic = ''; draw(); };
  E('#pT').onchange = ev => { st.topic = ev.target.value; draw(); };
  E('#pY').onchange = ev => { st.type = ev.target.value; draw(); };
  E('#pS').oninput = ev => { st.text = ev.target.value; draw(); };
  E('#pList').onchange = ev => { const id = ev.target.dataset.id; if (!id) return; ev.target.checked ? chosen.add(id) : chosen.delete(id); E('#pCnt').textContent = chosen.size + ' сонгосон'; };
  E('#pNew').onclick = () => editQuestion(null, q => { e.variants[vi].push(q.id); DB.save(); m.close(); App.refresh(); });
  E('#pOk').onclick = () => {
    const ord = DB.data.questions.filter(q => chosen.has(q.id)).sort((a, b) => (a.type === 'mc' ? 0 : 1) - (b.type === 'mc' ? 0 : 1)).map(q => q.id);
    e.variants[vi].push(...ord); DB.save(); m.close(); App.refresh();
  };
}

function autoBuild(e) {
  const pool = DB.data.questions.filter(q => !e.grade || q.grade == e.grade);
  const topics = [...new Set(pool.map(q => q.topic))].sort(byClass);
  const m = modal(`<h2>Автоматаар бүрдүүлэх</h2>
    <p class="mut">Сэдэв бүрээс хэдэн сонгох (С), нөхөх (Н) даалгавар авахыг заана. Бүх хувилбар ижил бүтэцтэй, давхцалгүй (боломжтой бол) асуултаар бүрдэнэ.</p>
    <table class="t"><tr><th>Сэдэв</th><th class="c">Санд С/Н</th><th class="c">С</th><th class="c">Н</th></tr>
    ${topics.map((t, i) => { const a = pool.filter(q => q.topic === t); return `<tr><td>${esc(t)}</td><td class="c">${a.filter(q => q.type === 'mc').length}/${a.filter(q => q.type === 'fill').length}</td>
      <td class="c"><input type="number" min="0" value="0" data-t="${i}" data-y="mc" style="width:60px"></td><td class="c"><input type="number" min="0" value="0" data-t="${i}" data-y="fill" style="width:60px"></td></tr>`; }).join('')}</table>
    <div class="row" style="margin-top:10px"><label class="f">Хувилбарын тоо<input type="number" id="abN" value="${e.variants.length}" min="1" max="8" style="width:80px"></label>
    <label class="chk"><input type="checkbox" id="abSh" checked> Даалгаврын дарааллыг хувилбар бүрт холих</label></div>
    <div class="row end" style="margin-top:12px"><button class="btn pri" id="abGo">Бүрдүүлэх</button></div>`, { wide: true });
  $('#abGo', m.el).onclick = () => {
    const N = Math.max(1, Math.min(8, +$('#abN', m.el).value || 4));
    const plan = $$('input[data-t]', m.el).map(i => ({ topic: topics[+i.dataset.t], type: i.dataset.y, n: +i.value || 0 })).filter(p => p.n > 0);
    if (!plan.length) return toast('Даалгаврын тоог оруулна уу', 'warn');
    const used = new Set(); const vars = [];
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    for (let k = 0; k < N; k++) {
      let mc = [], fill = [];
      for (const p of plan) {
        let c = shuffle(pool.filter(q => q.topic === p.topic && q.type === p.type && !used.has(q.id)));
        if (c.length < p.n) c = c.concat(shuffle(pool.filter(q => q.topic === p.topic && q.type === p.type && used.has(q.id))));
        const take = c.slice(0, p.n); take.forEach(q => used.add(q.id));
        (p.type === 'mc' ? mc : fill).push(...take.map(q => q.id));
      }
      if ($('#abSh', m.el).checked) { shuffle(mc); shuffle(fill); }
      vars.push([...mc, ...fill]);
    }
    e.variants = vars; DB.save(); m.close(); App.refresh(); toast('Бүрдүүллээ');
  };
}

/* ============================================================ ХЭВЛЭХ */
const PRINT_MODES = [
  ['blank', '🧾', 'Хоосон хариултын хуудас', 'Хувилж олшруулна. Сурагч кодоо 4 нүдэнд гараар бичнэ.'],
  ['variant', '📄', 'Шалгалтын материал', 'Хувилбар бүрийн асуултууд (+ хүсвэл хариултын хуудас).'],
  ['class', '👥', 'Ангийн бүтэн багц', 'Сурагч бүрт материал + кодтой хариултын хуудас.'],
  ['sheets', '🏷', 'Ангийн хариултын хуудас', 'Сурагч бүрийн код хэвлэгдсэн хуудас.'],
  ['key', '🔑', 'Зөв хариултын түлхүүр', 'Хувилбар бүрийн хариулт, будсан загвар.'],
  ['codes', '🔢', 'Кодын жагсаалт', 'Нэр ↔ код, тасдаж сурагчдад тараана.']
];

Pages.print = v => {
  if (App.state.print && !App.exams().some(x => x.id === App.state.print.exam)) App.state.print.exam = (App.exams()[0] || {}).id;
  const st = App.state.print = Object.assign({ exam: App.exams()[0] && App.exams()[0].id, mode: 'blank', cls: DB.classes()[0] || '', vars: null, assign: 'cycle', copies: 10, withSheet: true, names: DB.data.settings.printNames, paper: 'a4x2', half: true }, App.state.print || {});
  const e = DB.exam(st.exam);
  if (e && (!st.vars || st.vars.length !== e.variants.length)) st.vars = e.variants.map(() => true);
  const qs0 = e ? DB.variantQuestions(e, 0) : [];
  v.innerHTML = pageHead('Хэвлэх', 'Шалгалтаа сонгоод юу хэвлэхээ заана. Бүх хуудас A5 хэмжээтэй — A4 цаасан дээр 2-оор нь хэвлэж, дундуур нь хайчилна.') + `
  <div class="print-layout">
    <div class="card step"><div class="step-h"><span class="num">1</span>Шалгалт</div>
      <select id="prE" class="w100">${App.examOptions(st.exam)}</select>
      ${e ? `<div class="chips"><span class="chip">${e.variants.length} хувилбар</span><span class="chip">${qs0.length} даалгавар</span><span class="chip">${e.duration || 40} мин</span><span class="chip">${isWriteMode(e) ? 'нөхөхийг бичнэ' : 'нөхөхийг буддаг'}</span></div>` : ''}
    </div>
    <div class="card step"><div class="step-h"><span class="num">2</span>Юу хэвлэх вэ?</div>
      <div class="tiles">${PRINT_MODES.map(([k, ic, t, d]) => `<button class="tile ${st.mode === k ? 'on' : ''}" data-m="${k}"><span class="ic">${ic}</span><b>${t}</b><small>${d}</small></button>`).join('')}</div>
    </div>
    <div class="card step"><div class="step-h"><span class="num">3</span>Тохиргоо</div>
      <div id="prOpts" class="opts"></div>
      ${true ? `<div class="f"><span>Цаас</span><div class="seg" id="prPaper"><button data-p="a4x2" class="${st.paper === 'a4x2' ? 'on' : ''}">A4 дээр 2 хуудас</button><button data-p="a5" class="${st.paper === 'a5' ? 'on' : ''}">A5 цаас</button></div></div>` : ''}
    </div>
  </div>
  <div class="actionbar">
    <button class="btn pri lg" id="prGo">🖨 Хэвлэх</button><button class="btn lg" id="prPrev">👁 Урьдчилан харах</button>
    <span class="mut" id="prInfo"></span>
    <span class="hint">Хэвлэх цонхонд: <b>Margins — None</b>, <b>Scale — 100%</b>, <b>Background graphics ✓</b></span>
  </div>`;
  const opts = () => {
    const ex = DB.exam(st.exam);
    const varChecks = ex ? `<div class="f"><span>Хувилбар</span><div class="row tight">${ex.variants.map((_, i) => `<label class="pill"><input type="checkbox" data-vi="${i}" ${st.vars[i] ? 'checked' : ''}> ${varName(ex, i)}</label>`).join('')}</div></div>` : '';
    const clsSel = `<label class="f">Анги<select id="prC">${App.classOptions(st.cls, '— анги сонгох —')}</select></label>`;
    let h = '';
    if (st.mode === 'blank') h = (ex && examStructure(ex) ? `<div class="note info">Бүх хувилбарт <b>нэг ижил</b> хуудас. Сурагч хувилбарынхаа дугаарыг (А=1, Б=2, В=3, Г=4) хуудсан дээр будна.</div>
      <label class="f">Хэдэн хуудас<input type="number" id="prCp" min="1" value="${st.copies}" style="width:90px"></label>
      ${ex && halfFits(ex) ? `<label class="pill big"><input type="checkbox" id="prHf" ${st.half ? 'checked' : ''}> Хагас хуудас (A5-д 2, A4-т 4)</label>` : ''}`
      : varChecks + `<label class="f">Хувилбар бүрээс хэдэн хуудас<input type="number" id="prCp" min="1" value="${st.copies}" style="width:90px"></label>`);
    if (st.mode === 'variant') h = varChecks + `<label class="pill big"><input type="checkbox" id="prWs" ${st.withSheet ? 'checked' : ''}> Материалын ард хариултын хуудас</label>
      <label class="f">Хувилбар бүрийг (хариултын хуудастай нь) хамгийн ихдээ хэдэн нүүрт багтаах<input type="number" id="prMax" min="1" max="20" value="${st.maxPages || ''}" placeholder="жишээ: 4" style="width:110px"></label>`;
    if (st.mode === 'class' || st.mode === 'sheets') h = clsSel + `<label class="f">Хувилбар хуваарилах<select id="prA"><option value="cycle">Ээлжлэн (1, 2, 3, 4, 1, …)</option>
      ${ex ? ex.variants.map((_, i) => `<option value="${i}">Бүгдэд хувилбар ${varName(ex, i)}</option>`).join('') : ''}</select></label>
      <label class="pill big"><input type="checkbox" id="prNm" ${st.names ? 'checked' : ''}> Нэр хэвлэх</label>
      ${st.mode === 'sheets' ? `${ex && halfFits(ex) ? `<label class="pill big"><input type="checkbox" id="prHf" ${st.half ? 'checked' : ''}> Хагас хуудас (A5-д 2, A4-т 4)</label>` : ''}` : ''}
      ${ex && examStructure(ex) ? `<label class="pill big"><input type="checkbox" id="prHv" ${st.handVar ? 'checked' : ''}> Хувилбарыг сурагч гараар будна</label>
      <div class="note info">Чагталбал хариултын хуудсанд хувилбарын дугуй <b>будагдаагүй</b> гарна. Сурагч хувилбарынхаа дугаарыг өөрөө будна; камер будсан дугуйгаас уншина. Кодыг урьдчилж хэвлэсэн хэвээр.</div>`
      : ex ? `<div class="note">Энэ шалгалтын хувилбарууд өөр бүтэцтэй тул хариултын хуудас хувилбар бүрт тусдаа хэвлэгдэнэ — хувилбарыг гараар будах боломжгүй.</div>` : ''}`;
    if (st.mode === 'key') h = varChecks;
    if (st.mode === 'codes') h = clsSel;
    $('#prOpts').innerHTML = h;
    if ($('#prA')) $('#prA').value = st.assign;
  };
  opts();
  $('#prE').onchange = ev => { st.exam = ev.target.value; st.vars = null; App.refresh(); };
  $('.tiles').onclick = ev => { const b = ev.target.closest('.tile'); if (!b) return; st.mode = b.dataset.m; App.refresh(); };
  if ($('#prPaper')) $('#prPaper').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; st.paper = b.dataset.p; $$('#prPaper button').forEach(x => x.classList.toggle('on', x === b)); };
  v.addEventListener('change', ev => {
    const t = ev.target;
    if (t.dataset.vi) st.vars[+t.dataset.vi] = t.checked;
    if (t.id === 'prCp') st.copies = Math.max(1, +t.value || 1);
    if (t.id === 'prWs') st.withSheet = t.checked;
    if (t.id === 'prMax') st.maxPages = Math.max(0, +t.value || 0);
    if (t.id === 'prA') st.assign = t.value;
    if (t.id === 'prNm') st.names = t.checked;
    if (t.id === 'prHv') st.handVar = t.checked;
    if (t.id === 'prHf') st.half = t.checked;
    if (t.id === 'prC') st.cls = t.value;
  });
  $('#prPrev').onclick = () => buildPrint(st);
  $('#prGo').onclick = async () => { if (await buildPrint(st)) { App.setPageSize(st.paper === 'a4x2' ? 'A4 landscape' : 'A5 portrait'); setTimeout(() => window.print(), 300); } };
};

async function buildPrint(st) {
  const root = $('#printRoot');
  root.innerHTML = '';
  const e = DB.exam(st.exam);
  const studs = DB.data.students.filter(s => s.cls === st.cls).sort(byName);
  if (st.mode !== 'codes' && !e) { toast('Шалгалт сонгоно уу', 'warn'); return false; }
  if (['class', 'sheets', 'codes'].includes(st.mode) && !studs.length) { toast('Сурагчтай анги сонгоно уу', 'warn'); return false; }
  if (e) await preloadImages(e.variants.flat().map(id => (DB.q(id) || {}).image));
  const vlist = e ? e.variants.map((_, i) => i).filter(i => st.vars ? st.vars[i] : true) : [];
  let pages = 0;
  if (st.mode === 'blank') {
    if (!vlist.length) { toast('Хувилбар сонгоно уу', 'warn'); return false; }
    if (examStructure(e)) for (let k = 0; k < st.copies; k++) { root.insertAdjacentHTML('beforeend', renderSheet(e, null, null, { half: st.half })); pages++; }
    else for (const vi of vlist) for (let k = 0; k < st.copies; k++) { root.insertAdjacentHTML('beforeend', renderSheet(e, vi, null)); pages++; }
  } else if (st.mode === 'variant') {
    for (const vi of vlist) {
      if (st.maxPages) {
        const lim = Math.max(1, st.maxPages - (st.withSheet ? 1 : 0));   // хариултын хуудас 1 нүүр эзэлнэ
        const f = fitMaterial(root, e, vi, null, st.withSheet, lim);
        pages += f.pages;
        if (f.pages > lim) toast(`Хувилбар ${vi + 1}: ${st.maxPages} нүүрт багтсангүй (${f.pages} нүүр)`, 'warn', 6000);
      } else pages += appendMaterial(root, e, vi, null, st.withSheet);
      if (st.withSheet) { root.insertAdjacentHTML('beforeend', renderSheet(e, examStructure(e) ? null : vi, null)); pages++; }
    }
  } else if (st.mode === 'class' || st.mode === 'sheets') {
    studs.forEach((s, i) => {
      const vi = st.assign === 'cycle' ? i % e.variants.length : +st.assign;
      if (st.mode === 'class') pages += appendMaterial(root, e, vi, s);
      root.insertAdjacentHTML('beforeend', renderSheet(e, vi, s, { printName: st.names, handVar: st.handVar, half: st.half && st.mode === 'sheets' })); pages++;
    });
  } else if (st.mode === 'key') {
    for (const vi of vlist) {
      const qs = DB.variantQuestions(e, vi);
      root.insertAdjacentHTML('beforeend', `<div class="page plain"><h2>Түлхүүр — ${esc(e.name)} · Хувилбар ${vi + 1}</h2>
        <div class="keygrid">${qs.map((q, i) => `<div><b>${i + 1}.</b> ${esc(keyShow(q))} <span style="color:#777">(${fmtNum(+q.points)})</span></div>`).join('')}</div>
        ${qs.some(q => q.type === 'open') ? `<div style="font-size:7.5pt;margin-top:2mm;line-height:1.3">${qs.map((q, i) => q.type === 'open' ? `<div><b>${i + 1}.</b> ${esc(q.answer)}</div>` : '').join('')}</div>` : ''}
        <p style="font-size:8pt;color:#555">Нийт ${fmtNum(qs.reduce((a, q) => a + +q.points, 0))} оноо. Нөхөх даалгаврын хариулт: таслалаар тусгаарласан хэсэг бүр оноог тэнцүү хуваана.</p></div>`);
      root.insertAdjacentHTML('beforeend', renderSheet(e, vi, null, { key: true }));
      pages += 2;
    }
  } else if (st.mode === 'codes') {
    // Мөр бүрийг нэмээд хуудсанд багтаж байгаа эсэхийг хэмжинэ — багтахгүй бол шинэ хуудас (нэг ч сурагч алдагдахгүй)
    const cpages = [];
    const newPage = () => {
      const pg = document.createElement('div');
      pg.className = 'page plain codes';
      pg.innerHTML = `<h2>${esc(st.cls)} ангийн кодын жагсаалт <span class="cp-n"></span></h2>
        <p style="font-size:8pt;margin:0 0 2mm">Тасдаж сурагч бүрт өгнө. Багш нууцаар хадгална.</p><table class="cut"></table>`;
      root.appendChild(pg); cpages.push(pg);
      return pg;
    };
    let pg = newPage();
    studs.forEach((s, i) => {
      const row = `<tr><td style="width:8mm">${i + 1}</td><td>${esc(s.last)} ${esc(s.first)}</td><td class="code" style="font-size:12pt;text-align:right">${esc(s.code)}</td></tr>`;
      pg.querySelector('table').insertAdjacentHTML('beforeend', row);
      if (pg.scrollHeight > pg.clientHeight + 1 && pg.querySelectorAll('tr').length > 1) {
        const trs = pg.querySelectorAll('tr'); trs[trs.length - 1].remove();
        pg = newPage();
        pg.querySelector('table').insertAdjacentHTML('beforeend', row);
      }
    });
    cpages.forEach((x, k) => { x.querySelector('.cp-n').textContent = cpages.length > 1 ? `(${k + 1}/${cpages.length})` : ''; });
    const printed = root.querySelectorAll('.page.codes tr').length;
    if (printed !== studs.length) toast(`Анхаар: ${studs.length} сурагчаас ${printed} нь хуудсанд орсон`, 'err', 8000);
    pages += cpages.length;
  }
  if (!pages) { toast('Хэвлэх зүйл алга', 'warn'); return false; }
  // бүх зураг бүрэн ачаалагдаж дүрслэгдсэн эсэхийг хүлээх (хэвлэхэд зураг алга болохоос сэргийлнэ)
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map(i => (i.complete ? Promise.resolve() : new Promise(r => { i.onload = i.onerror = r; })).then(() => i.decode ? i.decode().catch(() => {}) : 0)));
  const bad = imgs.filter(i => !i.naturalWidth);
  if (bad.length) toast(`${bad.length} зураг ачаалагдсангүй: ${esc(bad[0].getAttribute('src').slice(0, 60))}`, 'err', 6000);
  // Хагас хуудсуудыг 2-оор нь нэг A5 нүүрт (дээр-доор) нийлүүлнэ
  if (root.querySelector(':scope > .page.sheet.half')) {
    const all = [...root.children];
    root.textContent = '';
    for (let i = 0; i < all.length; i++) {
      if (!all[i].matches('.page.sheet.half')) { root.appendChild(all[i]); continue; }
      const w = document.createElement('div');
      w.className = 'page halfpair';
      w.appendChild(all[i]);
      if (all[i + 1] && all[i + 1].matches('.page.sheet.half')) { w.appendChild(all[i + 1]); i++; pages--; }
      root.appendChild(w);
    }
  }
  if (st.paper === 'a4x2') {   // 2 A5-ийг нэг A4 (хэвтээ) дээр
    const all = [...root.children];
    root.textContent = '';
    for (let i = 0; i < all.length; i += 2) {
      const w = document.createElement('div');
      w.className = 'a4x2';
      w.appendChild(all[i]);
      if (all[i + 1]) w.appendChild(all[i + 1]);
      root.appendChild(w);
    }
    $('#prInfo').textContent = `${pages} A5 хуудас → ${Math.ceil(pages / 2)} A4 цаас`;
  } else $('#prInfo').textContent = `${pages} A5 хуудас`;
  root.scrollIntoView({ behavior: 'smooth' });
  return true;
}

/* ============================================================ УНШУУЛАХ */
const Scanner = {
  stream: null, timer: null, busy: false, paused: false, last: null,
  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) {
      toast('Камер нээгдсэнгүй: ' + esc(e.message) + '. "Зураг оруулах" товчийг ашиглана уу.', 'err', 5000); return false;
    }
    const vd = $('#vid'); vd.srcObject = this.stream; await vd.play();
    const tr = this.stream.getVideoTracks()[0];
    try { const c = tr.getCapabilities && tr.getCapabilities(); if (c && c.focusMode && c.focusMode.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}
    this.paused = false;
    this.timer = setInterval(() => this.tick(), 450);
    return true;
  },
  stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null;
  },
  tick() {
    const vd = $('#vid');
    if (this.busy || this.paused || !vd || !vd.videoWidth) return;
    this.busy = true;
    try {
      const r = OMR.process(vd, { qr: this.forceQr });
      const s = $('#camSt');
      this.noQr = r.needQr ? (this.noQr || 0) + 1 : 0;
      if (r.ok) {
        const key = r.qr.examId + r.qr.variant + r.code + r.answers.join('');
        if (this.last === key) {   // 2 дараалсан кадр ижил бол баталгаажуулна
          this.paused = true; this.last = null;
          if (navigator.vibrate) navigator.vibrate(120);
          beep();
          s.textContent = '✓ Уншлаа'; s.className = 'sf-st good';
          showScanResult(r);
        } else { this.last = key; s.textContent = 'Барьж байна... хөдөлгөөнгүй барина уу'; s.className = 'sf-st good'; }
      } else {
        this.last = null;
        s.textContent = this.noQr >= 5 ? 'QR уншигдахгүй байна — дээрх 📋 товчоор шалгалтаа сонгоно уу' : r.error; s.className = 'sf-st';
      }
    } catch (e) { console.error(e); }
    this.busy = false;
  }
};

function beep() {
  try { const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(); o.frequency.value = 880; o.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, 120); } catch (e) {}
}

Pages.scan = v => {
  v.innerHTML = pageHead('Уншуулах', 'Хариултын хуудсыг камерт харуулахад шалгалт, хувилбар, сурагчийг QR болон кодоор таньж автоматаар дүгнэнэ.') + `
  <div class="scan-wrap">
    <div>
      <div class="scan-actions">
        <button class="btn pri" id="camOn"><span>📷</span>Камер асаах</button>
        <label class="btn"><span>🖼</span>Зураг оруулах<input type="file" id="imgIn" accept="image/*" multiple hidden></label>
        <button class="btn" id="manual"><span>⌨</span>Гараар оруулах</button>
      </div>
      <p class="mut small">Зөвлөмж: хуудсыг гэрэлтэй, тэгш газар тавьж, утсыг хуудастай параллель барина. 4 булангийн хар тэмдэг заавал харагдана. Сүүдэр, гялбаанаас зайлсхийнэ.</p>
    </div>
    <div id="resBox"><div class="card empty">Уншсан хуудасны үр дүн энд гарна</div></div>
  </div>
  <h2>Сүүлд уншуулсан</h2><div id="recent"></div>
  <div id="scanFull" class="scan-full" hidden>
    <div class="sf-top"><button class="sf-x" id="sfClose" title="Хаах">✕</button><span class="sf-st" id="camSt">Хуудсыг хүрээнд багтаана уу</span><button class="sf-x" id="sfExam" title="QR уншигдахгүй үед шалгалтаа сонгох">📋</button><span class="sf-cnt" id="sfCnt"></span></div>
    <div class="sf-view"><video id="vid" playsinline muted></video><canvas id="sfFrozen" hidden></canvas><div class="guide" id="sfGuide"></div></div>
    <div class="sf-panel" id="sfPanel" hidden></div>
  </div>`;
  const full = $('#scanFull');
  const closeFull = () => { Scanner.stop(); full.hidden = true; document.body.classList.remove('scanning'); drawRecent(); };
  $('#camOn').onclick = async () => {
    full.hidden = false; document.body.classList.add('scanning');
    Scanner.saved = 0; $('#sfCnt').textContent = '';
    if (!(await Scanner.start())) closeFull();
  };
  $('#sfClose').onclick = closeFull;
  $('#sfExam').onclick = () => pickExamForQr(q => { Scanner.forceQr = q; $('#sfExam').textContent = q ? '📋✓' : '📋'; });
  $('#imgIn').onchange = async ev => {
    const files = [...ev.target.files]; ev.target.value = '';
    const queue = [];
    for (const f of files) {
      const im = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = URL.createObjectURL(f); });
      if (!im) continue;
      const r = OMR.process(im); r.fname = f.name; queue.push(r);
    }
    const next = () => { const r = queue.shift(); if (r) showScanResult(r, next); };
    next();
  };
  $('#manual').onclick = () => manualEntry();
  drawRecent();
};

function drawRecent() {
  const box = $('#recent'); if (!box) return;
  const rs = [...DB.data.results].sort((a, b) => b.scannedAt - a.scannedAt).slice(0, 15);
  box.innerHTML = rs.length ? `<div class="tbl-wrap"><table class="t"><tr><th>Хугацаа</th><th>Шалгалт</th><th>Код</th><th>Нэр</th><th>Хув.</th><th class="num">Оноо</th><th></th></tr>
    ${rs.map(r => { const s = DB.studentByCode(r.code), e = DB.exam(r.examId); const g = e ? gradeAnswers(DB.variantQuestions(e, r.variant - 1), r.answers) : { score: 0, max: 0 };
      return `<tr><td class="small">${fmtDate(r.scannedAt)}</td><td class="small">${esc(e ? e.name : r.examId)}</td><td class="code">${esc(r.code)}</td><td>${s ? esc(s.last + ' ' + s.first) : '–'}</td><td>${r.variant}</td>
      <td class="num"><b>${fmtNum(g.score)}</b>/${fmtNum(g.max)} <span class="mut">${fmtNum(g.max ? g.score / g.max * 100 : 0)}%</span></td><td class="num"><button class="btn sm" data-edit="${esc(r.examId + '|' + r.code)}">Засах</button> <button class="btn sm bad" data-del="${esc(r.examId + '|' + r.code)}">×</button></td></tr>`; }).join('')}</table></div>`
    : '<div class="card empty">Одоогоор үр дүн алга</div>';
  box.onclick = ev => {
    const k = ev.target.dataset.del || ev.target.dataset.edit; if (!k) return;
    const r = DB.data.results.find(x => x.examId + '|' + x.code === k);
    if (ev.target.dataset.del) { if (confirmBox('Энэ үр дүнг устгах уу?')) { DB.data.results = DB.data.results.filter(x => x !== r); DB.save(); drawRecent(); } }
    else { const e = DB.exam(r.examId); if (e) showScanResult({ ok: true, manual: true, exam: e, variant: r.variant, qr: { examId: e.id, variant: r.variant, code: r.code }, questions: DB.variantQuestions(e, r.variant - 1), answers: [...r.answers] }); }
  };
}

function manualEntry(examId, code) {
  const m = modal(`<h2>Гараар оруулах</h2>
    <div class="row"><label class="f grow">Шалгалт<select id="meE">${App.examOptions(examId || App.state.scanExam)}</select></label>
    <label class="f">Хувилбар<select id="meV"></select></label></div>
    <div class="row end" style="margin-top:12px"><button class="btn pri" id="meGo">Үргэлжлүүлэх</button></div>`);
  const fillV = () => { const e = DB.exam($('#meE', m.el).value); $('#meV', m.el).innerHTML = e ? e.variants.map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('') : ''; };
  fillV(); $('#meE', m.el).onchange = fillV;
  $('#meGo', m.el).onclick = () => {
    const e = DB.exam($('#meE', m.el).value); if (!e) return;
    const vn = +$('#meV', m.el).value; m.close();
    const qs = DB.variantQuestions(e, vn - 1);
    const r = { ok: true, manual: true, exam: e, variant: vn, qr: { examId: e.id, variant: vn, code: code || '' }, questions: qs, answers: qs.map(q => q.type === 'mc' ? '' : fillGroups(q).map(g => '_'.repeat(g.length)).join(',')) };
    if ($('#resBox')) showScanResult(r);
    else { const mm = modal('<div id="resBox"></div>', { wide: true, onClose: () => App.refresh() }); showScanResult(r, () => mm.close()); }
  };
}

function drawCrop(cv, b) {
  const cx = cv.getContext('2d'), im = cx.createImageData(40, 40);
  b.crop.forEach((g, k) => { im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = g; im.data[k * 4 + 3] = 255; });
  cx.putImageData(im, 0, 0);
}

/* Шифр (код) гараар оруулах/засах талбар */
function codeInput(id, code) {
  return `<label class="code-edit" title="4 оронтой шифрийг гараар бичиж засна">✎ Шифр<input id="${id}" class="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" value="${esc(code || '')}" placeholder="____"></label>`;
}
function bindCodeInput(el, set) {
  if (!el) return;
  el.oninput = () => { const v = el.value.replace(/\D/g, '').slice(0, 4); if (v !== el.value) el.value = v; if (v.length === 4) set(v); };
  el.onchange = () => { const v = el.value.replace(/\D/g, ''); if (v.length && v.length !== 4) { el.style.borderColor = 'var(--bad)'; toast('Шифр 4 оронтой байна', 'warn'); } };
  el.onkeydown = ev => { if (ev.key === 'Enter') ev.preventDefault(); };
}
/* Код өөрчилсөн бол хуучин үр дүнг шинэ код руу шилжүүлэх */
function saveResultCode(e, code, origCode, isEdit) {
  const ex = DB.data.results.find(x => x.examId === e.id && x.code === code);
  if (isEdit && origCode && code !== origCode) {
    if (ex && !confirmBox(`${code} шифртэй сурагчийн үр дүн аль хэдийн байна. Түүнийг солих уу?`)) return false;
    DB.data.results = DB.data.results.filter(x => !(x.examId === e.id && x.code === origCode));
    return true;
  }
  if (ex && !isEdit && !confirmBox('Хуучин үр дүнг солих уу?')) return false;
  return true;
}

function showScanResult(r, onDone) {
  if (Scanner.stream && !onDone && $('#sfPanel')) return showScanPanel(r);
  const box = $('#resBox');
  const done = () => { if (onDone) onDone(); else if (Scanner.stream) { Scanner.paused = false; const s = $('#camSt'); if (s) { s.textContent = 'Дараагийн хуудсыг харуулна уу'; s.className = 'st'; } } };
  if (!r.ok) {
    box.innerHTML = `<div class="card"><b style="color:var(--bad)">Уншиж чадсангүй${r.fname ? ' — ' + esc(r.fname) : ''}</b><p>${esc(r.error)}</p>
      ${r.needQr ? `<div class="note info" style="margin-bottom:10px">Хуудасны булангууд олдсон. Шалгалтаа сонговол QR-гүйгээр уншина:
        <div class="row" style="margin-top:8px"><select id="rqE" class="grow">${App.examOptions(App.state.scanExam)}</select><button class="btn pri" id="rqGo">Энэ шалгалтаар унших</button></div></div>` : ''}
      <canvas class="ov" id="ovc"></canvas>
      <div class="row end" style="margin-top:8px"><button class="btn" id="rsMan">⌨ Гараар оруулах</button><button class="btn" id="rsSkip">Дараагийнх</button></div></div>`;
    if (r.G) OMR.drawOverlay(r, $('#ovc'));
    $('#rsSkip').onclick = done;
    $('#rsMan').onclick = () => manualEntry();
    if (r.needQr) $('#rqGo').onclick = () => {
      const q = qrFor($('#rqE').value); App.state.scanExam = q.examId;
      const r2 = OMR.readWith(r.ctx, q, true); r2.fname = r.fname; showScanResult(r2, onDone);
    };
    if (!onDone && Scanner.stream) { /* камерын горимд алдааг харуулахгүй */ }
    return;
  }
  if (!r.variant) return chooseVariant(r, box, () => showScanResult(r, onDone), done);
  const e = r.exam;
  let qs = r.questions;
  let code = r.code != null ? r.code : r.qr.code;
  let codeLow = !!r.codeLow;
  const studs = DB.data.students.slice().sort((a, b) => byClass(a.cls, b.cls) || byName(a, b));
  const ans = r.answers;
  const lowSet = new Set(r.lowConf || []);
  const lowQ = new Set([...lowSet].map(k => +k.split(':')[0]));
  const render = () => {
    const st = DB.studentByCode(code);
    const g = gradeAnswers(qs, ans);
    const exist = code && DB.data.results.find(x => x.examId === e.id && x.code === code);
    box.innerHTML = `<div class="card">
      <div class="row"><div class="grow"><b>${esc(e.name)}</b>${r.manualQr ? ' <span class="badge mid">QR-гүй уншсан</span>' : ''}<br><span class="mut">${r.fname ? esc(r.fname) : ''}</span>
        <div class="row tight" style="margin-top:6px"><span class="mut small">Хувилбар:</span>${e.variants.map((_, k) => `<button class="btn sm ${r.variant === k + 1 ? 'pri' : ''}" data-var="${k + 1}">${varName(e, k)}</button>`).join('')}
        ${r.ctx ? `<select id="rsEx" class="small" style="padding:4px 6px" title="Өөр шалгалтын хуудас бол"><option value="">Өөр шалгалтаар унших…</option>${DB.data.exams.filter(x => x.id !== e.id).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : ''}</div></div>
      <div class="score-big">${fmtNum(g.score)}<span class="mut" style="font-size:16px">/${fmtNum(g.max)} · ${fmtNum(g.max ? g.score / g.max * 100 : 0)}%</span></div></div>
      <div class="row" style="margin:8px 0">
        ${codeInput('rsCode', code)}
        ${r.qr.code ? `<b>${st ? esc(st.last + ' ' + st.first + ' · ' + st.cls) : code ? '<span style="color:var(--warn)">Бүртгэлгүй код</span>' : ''}</b>`
        : `${r.codeSrc === 'hand' ? `<div style="width:100%"><div class="row" style="gap:6px">${(r.codeBoxes || []).map((b, i) => `<div style="text-align:center"><canvas data-cb="${i}" width="40" height="40" style="width:46px;height:46px;border:2px solid ${b.blank ? '#ccc' : b.p < OMR.DIGIT_CONF ? '#f59e0b' : '#2563eb'};border-radius:6px"></canvas><div class="small"><b>${b.blank ? '·' : b.d}</b></div></div>`).join('')}
            <div class="grow small">Гараар бичсэн код: <b class="code">${esc((r.codeRaw || '').replace(/_/g, '·'))}</b><br>
            ${code ? `→ <b class="code">${esc(code)}</b> ${st ? esc(st.last + ' ' + st.first + ' · ' + st.cls) : '<span style="color:var(--warn)">бүртгэлгүй</span>'}` : '<span style="color:var(--bad)">танигдсангүй</span>'}
            ${codeLow ? '<br><b style="color:var(--warn)">⚠ Эргэлзээтэй — сурагчийг шалгана уу</b>' : ''}</div></div></div>` : ''}
          <label class="f grow">${r.codeSrc === 'hand' ? 'Сурагч (шаардлагатай бол солино)' : 'Сурагч сонгох (хоосон хуудас)'}<select id="rsSt"><option value="">— сонгох —</option>${studs.map(s => `<option value="${esc(s.code)}" ${s.code === code ? 'selected' : ''}>${esc(s.cls)} · ${esc(s.last)} ${esc(s.first)} (${esc(s.code)})</option>`).join('')}</select></label>`}
      </div>
      ${exist && (!r.manual || (r.origCode && code !== r.origCode)) ? `<div class="note">Энэ сурагчийн үр дүн өмнө нь хадгалагдсан байна (${fmtNum(gradeAnswers(qs, exist.answers).score)} оноо). Хадгалбал солигдоно.</div>` : ''}
      ${(bl => bl.length ? `<div class="note">○ <b>${bl.length} даалгавар хоосон</b> (будаагүй/бичээгүй): ${bl.join(', ')}-р даалгавар. Сурагч үнэхээр хоосон орхисон эсэхийг шалгана уу.</div>` : '')(blankItems(qs, ans))}
      ${lowSet.size ? `<div class="note">⚠ ${lowQ.size} даалгаварт эргэлзээтэй уншилт байна (сул/баллуурдсан дугуй эсвэл тодорхой бус цифр). Шар хүрээтэй даалгавар дээр дарж зурагтай нь харьцуулна уу.</div>` : ''}
      <div class="ans-grid" style="margin-top:10px">${qs.map((q, i) => {
        const d = g.details[i], a = ans[i] || '';
        const cls = d.ok ? 'ok' : (d.s > 0 ? 'part' : 'no');
        let shown = ansShow(q, a);
        if (q.type === 'fill') shown = fillShow(q, a);
        const low = lowQ.has(i);
        return `<div class="ans ${cls} ${/[*_]/.test(a) || !a || low ? 'warn' : ''} ${q.type !== 'open' && fillBlank(a) ? 'bl' : ''}" data-i="${i}" ${low ? 'style="outline:2px solid #f59e0b"' : ''}><small>${i + 1}.${low ? ' ⚠ шалга' : ''}</small><b>${esc(shown)}</b><small>${d.ok ? '✓' : 'зөв: ' + esc(q.answer)}</small></div>`;
      }).join('')}</div>
      <p class="mut small">Хариулт дээр дарж засна. <b>*</b> — давхар будсан, <b>–/·</b> — будаагүй.</p>
      <div class="row end"><button class="btn" id="rsSkip">Алгасах</button><button class="btn ok lg" id="rsSave">✓ Хадгалах</button></div>
      ${r.G ? '<canvas class="ov" id="ovc" style="margin-top:10px"></canvas>' : ''}
    </div>`;
    if (r.G) OMR.drawOverlay(r, $('#ovc'));
    if ($('#rsSt')) $('#rsSt').onchange = ev => { code = ev.target.value; codeLow = false; render(); };
    bindCodeInput($('#rsCode'), v => { if (v === code) return; code = v; codeLow = false; render(); const c = $('#rsCode'); if (c) { c.focus(); c.setSelectionRange(4, 4); } });
    $$('[data-var]', box).forEach(b => b.onclick = () => { r.variant = +b.dataset.var; qs = r.questions = DB.variantQuestions(e, r.variant - 1); render(); });
    if ($('#rsEx')) $('#rsEx').onchange = ev => { if (!ev.target.value) return; const r2 = OMR.readWith(r.ctx, qrFor(ev.target.value, code), true); r2.fname = r.fname; showScanResult(r2, onDone); };
    (r.codeBoxes || []).forEach((b, i) => { const cv = $(`canvas[data-cb="${i}"]`, box); if (cv) drawCrop(cv, b); });
    $('#rsSkip').onclick = () => { box.innerHTML = '<div class="card empty">Алгаслаа</div>'; done(); };
    $('#rsSave').onclick = () => {
      if (!code) return toast('Сурагчийг сонгоно уу', 'warn');
      if (codeLow && !confirmBox('Гараар бичсэн код эргэлзээтэй танигдсан. Сонгосон сурагч зөв үү?')) return;
      if (!DB.isCode(code) && !DB.studentByCode(code)) return toast('Шифр 4 оронтой тоо байх ёстой', 'warn');
      if (!saveResultCode(e, code, r.origCode, !!r.manual)) return;
      DB.upsertResult({ examId: e.id, code, variant: r.variant, answers: ans.slice(), cls: (DB.studentByCode(code) || {}).cls || '', scannedAt: Date.now(), source: r.manual ? 'manual' : 'scan' });
      toast(`Хадгаллаа: ${fmtNum(g.score)}/${fmtNum(g.max)}`);
      box.innerHTML = `<div class="card empty">✓ Хадгалагдлаа (${esc(code)} — ${fmtNum(g.score)} оноо)</div>`;
      drawRecent(); done();
    };
    $$('.ans', box).forEach(el => el.onclick = () => editAnswer(qs[+el.dataset.i], +el.dataset.i));
  };
  const editAnswer = (q, i) => {
    if (q.type === 'open') return openScoreModal(q, i, ans[i], v => { ans[i] = v; render(); });
    if (q.type === 'mc') {
      const m = modal(`<h3>${i + 1}-р даалгавар</h3><div class="pick-opts">${(q.options.length ? q.options : [1, 2, 3, 4, 5]).map((_, k) => `<button class="${ans[i] === LETTERS[k] ? 'on' : ''}" data-v="${LETTERS[k]}">${optL(q, k)}</button>`).join('')}<button data-v="" style="width:auto;border-radius:20px;padding:0 12px">Хоосон</button></div>`);
      m.el.onclick = ev => { if (ev.target.dataset.v !== undefined) { ans[i] = ev.target.dataset.v; lowQ.delete(i); lowSet.delete(i + ":b"); m.close(); render(); } };
    } else {
      const bs = (r.boxes || []).filter(b => b.q === i);
      fillEditModal(q, i, ans[i], bs, v => { ans[i] = v; bs.forEach(b => lowSet.delete(i + ':' + b.letter)); lowQ.delete(i); render(); });
    }
  };
  render();
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* QR-гүй уншихад хэрэглэх шалгалтын мэдээлэл */
function qrFor(examId, code) {
  const e = DB.exam(examId);
  return { examId, variant: 0, code: code || '', mode: isWriteMode(e) ? 'w' : 'b', common: !!examStructure(e) };
}
function pickExamForQr(cb) {
  const m = modal(`<h3>QR уншигдахгүй хуудсыг аль шалгалтаар уншуулах вэ?</h3>
    <p class="mut small">Сонгосон шалгалт зөвхөн QR уншигдахгүй үед хэрэглэгдэнэ. QR уншигдвал QR-ийнхоо дагуу.</p>
    <select id="pqE" class="w100">${App.examOptions(Scanner.forceQr && Scanner.forceQr.examId)}</select>
    <div class="row end" style="margin-top:12px"><button class="btn" id="pqOff">Цуцлах</button><button class="btn pri" id="pqOk">Сонгох</button></div>`);
  $('#pqOk', m.el).onclick = () => { cb(qrFor($('#pqE', m.el).value)); m.close(); };
  $('#pqOff', m.el).onclick = () => { cb(null); m.close(); };
}

/* Задгай даалгаврын оноо оруулах (багш) */
function openScoreModal(q, i, cur, cb) {
  const max = +q.points || 0;
  const m = modal(`<h3>${i + 1}-р даалгавар — задгай (${fmtNum(max)} оноо)</h3>
    <div class="mut small" style="margin-bottom:8px">${q.text.replace(/<[^>]+>/g, ' ').slice(0, 220)}</div>
    ${q.answer ? `<div class="note info small" style="margin-bottom:10px"><b>Хариу, заавар:</b> ${esc(q.answer)}</div>` : ''}
    <div class="pick-opts">${Array.from({ length: Math.floor(max) + 1 }, (_, k) => `<button class="${String(cur) === String(k) ? 'on' : ''}" data-v="${k}">${k}</button>`).join('')}
    <button data-v="" style="width:auto;border-radius:20px;padding:0 12px">Дараа оруулах</button></div>`);
  m.el.onclick = ev => { if (ev.target.dataset.v !== undefined) { cb(ev.target.dataset.v); m.close(); } };
}

/* Хувилбар будаагүй / давхар будсан үед багшаар сонгуулах */
function chooseVariant(r, box, cont, skip) {
  const n = r.exam.variants.length;
  box.innerHTML = `<div class="card" style="margin:0"><b style="color:var(--warn)">⚠ ${r.varIssue === 'absent' ? 'Будсан хувилбар энэ шалгалтад сайтад ороогүй байна' : 'Хувилбар ' + (r.varIssue === 'multi' ? 'давхар будсан' : 'будаагүй') + ' байна'}</b>
    <p class="mut small" style="margin:6px 0 10px">${esc(r.exam.name)} · ${r.code ? 'код ' + esc(r.code) : ''}. Сурагчийн материалын хувилбарыг сонгоно уу:</p>
    <div class="pick-opts">${Array.from({ length: n }, (_, k) => `<button data-v="${k + 1}" style="width:auto;border-radius:12px;padding:0 16px">${varName(r.exam, k)}</button>`).join('')}</div>
    <div class="row end" style="margin-top:10px"><button class="btn" id="cvSkip">Алгасах</button></div></div>`;
  box.querySelector('.pick-opts').onclick = ev => {
    const v = +ev.target.dataset.v; if (!v) return;
    r.variant = v; r.questions = DB.variantQuestions(r.exam, v - 1); cont();
  };
  $('#cvSkip', box).onclick = () => { box.innerHTML = ''; skip && skip(); };
}

/* Нөхөх даалгаврын хариултыг хэсэг тус бүрээр засах */
function fillEditModal(q, i, cur, bs, onOk) {
  const gs = fillGroups(q), parts = fillParts(q, cur);
  const crops = bs.length ? `<div class="row" style="gap:6px;margin-bottom:10px">${bs.map(b => `<div style="text-align:center"><canvas data-l="${b.letter}" width="40" height="40" style="width:52px;height:52px;border:2px solid ${b.blank ? '#ccc' : b.p < OMR.DIGIT_CONF ? '#f59e0b' : '#16a34a'};border-radius:6px"></canvas><div class="small"><b>${b.blank ? '·' : b.d}</b></div></div>`).join('')}</div>` : '';
  const m = modal(`<h3>${i + 1}-р даалгавар <span class="mut">(зөв: ${esc(q.answer)})</span></h3>${crops}
    ${gs.map((g, k) => `<label class="f" style="margin-bottom:8px">${k + 1}) хэсэг — ${g.length} цифр<input type="text" inputmode="numeric" data-k="${k}" value="${esc(parts[k].replace(/[_*]/g, ''))}" maxlength="${Math.max(g.length, parts[k].length)}" style="font-size:22px;letter-spacing:4px;width:100%"></label>`).join('')}
    <div class="row end" style="margin-top:6px"><button class="btn pri" id="faOk">OK</button></div>`);
  bs.forEach(b => { const cv = $(`canvas[data-l="${b.letter}"]`, m.el); if (cv) drawCrop(cv, b); });
  const ins = $$('input[data-k]', m.el);
  ins[0].focus();
  const ok = () => { onOk(ins.map(x => x.value.replace(/\D/g, '')).join(',')); m.close(); };
  $('#faOk', m.el).onclick = ok;
  ins.forEach(x => x.onkeydown = ev => { if (ev.key === 'Enter') ok(); });
}

/* Камерын бүтэн дэлгэцийн горимын үр дүн: нэг дэлгэцэд багтана, гүйлгэх шаардлагагүй */
function showScanPanel(r) {
  const panel = $('#sfPanel'), frozen = $('#sfFrozen'), vid = $('#vid');
  const e = r.exam, ans = r.answers;
  let qs = r.questions;
  let code = r.code != null ? r.code : r.qr.code, codeLow = !!r.codeLow;
  const lowSet = new Set(r.lowConf || []);
  const lowQ = new Set([...lowSet].map(k => +k.split(':')[0]));
  OMR.drawOverlay(r, frozen);
  frozen.hidden = false; vid.style.visibility = 'hidden'; $('#sfGuide').hidden = true;
  const resume = () => {
    panel.hidden = true; frozen.hidden = true; vid.style.visibility = ''; $('#sfGuide').hidden = false;
    Scanner.paused = false; Scanner.last = null;
    const s = $('#camSt'); s.textContent = 'Дараагийн хуудсыг харуулна уу'; s.className = 'sf-st';
  };
  if (!r.variant) { panel.hidden = false; return chooseVariant(r, panel, () => showScanPanel(r), resume); }
  const studs = DB.data.students.slice().sort((a, b) => byClass(a.cls, b.cls) || byName(a, b));
  const render = () => {
    const st = DB.studentByCode(code), g = gradeAnswers(qs, ans);
    const p100 = g.max ? g.score / g.max * 100 : 0;
    const exist = code && DB.data.results.find(x => x.examId === e.id && x.code === code);
    const who = st ? `<b>${esc(st.last)} ${esc(st.first)}</b> · ${esc(st.cls)} · <span class="code">${esc(code)}</span>`
      : (code ? `<span class="code">${esc(code)}</span> <span style="color:var(--warn)">бүртгэлгүй</span>` : '<span style="color:var(--bad)">Сурагч танигдсангүй</span>');
    const needPick = !r.qr.code && (codeLow || !st);
    const warns = [];
    if (codeLow) warns.push(`Гараар бичсэн код «${esc((r.codeRaw || '').replace(/_/g, '·'))}» эргэлзээтэй`);
    if (lowQ.size) warns.push(`${lowQ.size} даалгавар эргэлзээтэй (шар)`);
    const blanks = blankItems(qs, ans);
    if (blanks.length) warns.push(`<b>${blanks.length} даалгавар хоосон</b> (${blanks.join(', ')})`);
    if (exist) warns.push('Өмнө хадгалсан үр дүнг солино');
    panel.innerHTML = `
      <div class="sf-head">
        <div class="sf-score"><b>${fmtNum(g.score)}</b><span>/${fmtNum(g.max)}</span><em>${fmtNum(p100)}%</em><i class="badge ${p100 >= 70 ? 'easy' : p100 >= 60 ? 'mid' : 'hard'}">${letterGrade(p100)}</i></div>
        <div class="sf-who">${who}<div class="mut small">${esc(e.name)}</div>
          <div class="row tight" style="margin-top:4px">${e.variants.map((_, k) => `<button class="btn sm ${r.variant === k + 1 ? 'pri' : ''}" data-var="${k + 1}" style="padding:3px 9px">${varName(e, k)}</button>`).join('')}</div></div>
      </div>
      <div class="sf-code">${codeInput('sfCode', code)}</div>
      ${needPick || !r.qr.code ? `<select id="sfSt" class="w100 sf-sel"><option value="">— сурагч сонгох —</option>${studs.map(s => `<option value="${esc(s.code)}" ${s.code === code ? 'selected' : ''}>${esc(s.cls)} · ${esc(s.last)} ${esc(s.first)} (${esc(s.code)})</option>`).join('')}</select>` : ''}
      ${warns.length ? `<div class="sf-warn">⚠ ${warns.join(' · ')}</div>` : ''}
      <div class="sf-grid">${qs.map((q, i) => {
        const d = g.details[i], a = ans[i] || '';
        let shown = ansShow(q, a);
        if (q.type === 'fill') shown = fillShow(q, a);
        const cls = d.ok ? 'ok' : (d.s > 0 ? 'part' : 'no');
        return `<button class="ac ${cls} ${q.type === 'fill' ? 'wide' : ''} ${lowQ.has(i) ? 'low' : ''} ${q.type !== 'open' && fillBlank(a) ? 'bl' : ''}" data-i="${i}"><small>${i + 1}</small>${esc(shown)}</button>`;
      }).join('')}</div>
      <div class="sf-btns"><button class="btn lg" id="sfSkip">Алгасах</button><button class="btn ok lg" id="sfSave">✓ Хадгалах</button></div>`;
    if ($('#sfSt')) $('#sfSt').onchange = ev => { code = ev.target.value; codeLow = false; render(); };
    bindCodeInput($('#sfCode'), v => { if (v === code) return; code = v; codeLow = false; render(); const c = $('#sfCode'); if (c) { c.focus(); c.setSelectionRange(4, 4); } });
    $$('[data-var]', panel).forEach(b => b.onclick = () => { r.variant = +b.dataset.var; qs = r.questions = DB.variantQuestions(e, r.variant - 1); render(); });
    $('#sfSkip').onclick = resume;
    $('#sfSave').onclick = () => {
      if (!code) return toast('Сурагчийг сонгоно уу', 'warn');
      DB.upsertResult({ examId: e.id, code, variant: r.variant, answers: ans.slice(), cls: (DB.studentByCode(code) || {}).cls || '', scannedAt: Date.now(), source: 'scan' });
      Scanner.saved = (Scanner.saved || 0) + 1;
      $('#sfCnt').textContent = `✓ ${Scanner.saved}`;
      toast(`Хадгаллаа: ${fmtNum(g.score)}/${fmtNum(g.max)} (${fmtNum(p100)}%)`);
      resume();
    };
    $$('.ac', panel).forEach(el => el.onclick = () => {
      const i = +el.dataset.i, q = qs[i];
      if (q.type === 'open') return openScoreModal(q, i, ans[i], v => { ans[i] = v; render(); });
      if (q.type === 'mc') {
        const m = modal(`<h3>${i + 1}-р даалгавар</h3><div class="pick-opts">${(q.options.length ? q.options : [1, 2, 3, 4, 5]).map((_, k) => `<button class="${ans[i] === LETTERS[k] ? 'on' : ''}" data-v="${LETTERS[k]}">${optL(q, k)}</button>`).join('')}<button data-v="" style="width:auto;border-radius:20px;padding:0 12px">Хоосон</button></div><p class="mut small">Зөв хариулт: <b>${esc(q.answer)}</b></p>`);
        m.el.onclick = ev => { if (ev.target.dataset.v !== undefined) { ans[i] = ev.target.dataset.v; lowQ.delete(i); lowSet.delete(i + ":b"); m.close(); render(); } };
      } else {
        const bs = (r.boxes || []).filter(b => b.q === i);
        fillEditModal(q, i, ans[i], bs, v => { ans[i] = v; bs.forEach(b => lowSet.delete(i + ':' + b.letter)); lowQ.delete(i); render(); });
      }
    });
  };
  render();
  panel.hidden = false;
}

/* ============================================================ АНАЛИЗ */
Pages.analysis = v => {
  if (App.state.ana && !App.exams().some(x => x.id === App.state.ana.exam)) App.state.ana.exam = null;
  if (App.state.ana && !App.state.ana.exam) delete App.state.ana.exam;
  const st = App.state.ana = Object.assign({ exam: (App.exams().find(e => DB.data.results.some(r => r.examId === e.id)) || App.exams()[0] || {}).id, cls: '', variant: 0, sort: 'p', view: 'list' }, App.state.ana || {});
  if (st.view !== 'exam' || !DB.exam(st.exam)) return anaOverview(v, st);
  const e = DB.exam(st.exam);
  if (!e) { v.innerHTML = '<div class="card empty">Шалгалт алга</div>'; return; }
  const allRows = ANA.rows(e);
  // ангийн түвшин: 10, 11, 12 эсвэл «Бусад»
  const gkey = c => { const n = parseInt(c, 10); return n ? String(n) : 'other'; };
  const gname = k => k === 'other' ? 'Бусад' : k + '-р анги';
  const gkeys = [...new Set(allRows.map(x => gkey(x.cls)))].sort((a, b) => a === 'other' ? 1 : b === 'other' ? -1 : a - b);
  if (st.grade && !gkeys.includes(st.grade)) st.grade = '';
  st.sel = st.sel instanceof Set ? st.sel : new Set(st.sel || []);
  if (!st.sel.size) st.onlySel = false;
  const all = allRows.filter(x => (!st.grade || gkey(x.cls) === st.grade) && (!st.onlySel || st.sel.has(x.code)));
  const classes = [...new Set(all.map(x => x.cls))].sort(byClass);
  if (st.cls && !classes.includes(st.cls)) st.cls = '';
  const rows = all.filter(x => !st.cls || x.cls === st.cls);
  const S = ANA.summary(rows);
  const pendN = rows.filter(x => x.g.details.some(d => d.pending)).length;
  const filterTitle = [st.grade ? gname(st.grade) : '', st.cls ? st.cls + ' анги' : '', st.onlySel ? `сонгосон ${rows.length} сурагч` : ''].filter(Boolean).join(' · ') || 'Бүх сурагч';
  v.innerHTML = pageHead('Анализ', 'Анги, хувилбар, даалгавар, сэдэв бүрийн гүйцэтгэл. Excel тайлан татаж эсвэл хэвлэж болно.', `<button class="btn" id="anBack">← ${esc(e.name)}: ангиуд</button>`) + `
  <div class="card no-print"><div class="row">
    <label class="f grow">Шалгалт<select id="anE">${App.examOptions(st.exam)}</select></label>
    <label class="f">Анги<select id="anC"><option value="">${st.grade ? gname(st.grade) + ' бүгд' : 'Бүх анги'} (${all.length})</option>${classes.map(c => `<option ${c === st.cls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <button class="btn pri" id="anR">📋 Шалгалтын дүгнэлт</button><button class="btn" id="anX">📤 Excel тайлан</button><button class="btn" id="anP">🖨 Хэвлэх</button></div>
    <div class="row" style="margin-top:12px">
      <div class="seg" id="anG"><button data-g="" class="${!st.grade ? 'on' : ''}">Бүгд (${allRows.length})</button>${gkeys.map(k => `<button data-g="${k}" class="${st.grade === k ? 'on' : ''}">${gname(k)} (${allRows.filter(x => gkey(x.cls) === k).length})</button>`).join('')}</div>
      <button class="btn" id="anSel">☑ Сурагч сонгох${st.sel.size ? ` <b>(${st.sel.size})</b>` : ''}</button>
      <label class="pill ${st.sel.size ? '' : 'dis'}"><input type="checkbox" id="anOnly" ${st.onlySel ? 'checked' : ''} ${st.sel.size ? '' : 'disabled'}> Зөвхөн чагталсан сурагчид</label>
    </div></div>
  ${!rows.length ? '<div class="card empty">Энэ шалгалтад үр дүн алга. "Уншуулах" хэсгээс хариултын хуудсуудыг уншуулна уу.</div>' : `
  <h2>${esc(e.name)} — ${esc(filterTitle)}</h2>
  ${pendN ? `<div class="note" style="margin-bottom:12px">✍ ${pendN} сурагчийн задгай даалгаврын оноо хараахан оруулаагүй тул тэр хэсгийг 0 гэж тооцож байна. <a href="#" id="anPend">Задгай оноо оруулах →</a></div>` : ''}
  <div class="grid-stats">
    <div class="stat"><b>${S.n}</b><span>Шалгалт өгсөн</span></div>
    <div class="stat"><b>${fmtNum(S.mean)}</b><span>Дундаж оноо (${fmtNum(S.maxPts)}-аас)</span></div>
    <div class="stat"><b>${fmtNum(S.meanP)}%</b><span>Гүйцэтгэлийн хувь</span></div>
    <div class="stat"><b>${fmtNum(S.median)}</b><span>Медиан</span></div>
    <div class="stat"><b>${fmtNum(S.sd)}</b><span>Стандарт хазайлт</span></div>
    <div class="stat"><b>${fmtNum(S.min)} – ${fmtNum(S.max)}</b><span>Хамгийн бага – их</span></div>
    <div class="stat"><b>${fmtNum(S.pass)}%</b><span>Амжилт (≥${DB.data.settings.passPct}%)</span></div>
    <div class="stat"><b>${fmtNum(S.quality)}%</b><span>Чанар (≥${DB.data.settings.qualityPct}%)</span></div>
  </div>
  <div class="charts" style="margin-top:14px">
    <div class="chart-box"><h3>Үнэлгээний тархалт</h3><div class="cv"><canvas id="chG"></canvas></div></div>
    <div class="chart-box"><h3>Онооны гистограмм</h3><div class="cv"><canvas id="chH"></canvas></div></div>
    ${classes.length > 1 && !st.cls ? '<div class="chart-box"><h3>Ангиудын харьцуулалт</h3><div class="cv"><canvas id="chC"></canvas></div></div>' : ''}
    <div class="chart-box"><h3>Сэдвийн эзэмшил (%)</h3><div class="cv"><canvas id="chT"></canvas></div></div>
    <div class="chart-box"><h3>Хувилбараар дундаж (%)</h3><div class="cv"><canvas id="chV"></canvas></div></div>
  </div>
  ${classes.length > 1 ? `<h2>Ангиудын харьцуулалт</h2><div class="tbl-wrap"><table class="t"><tr><th>Анги</th><th class="num">Сурагч</th><th class="num">Дундаж</th><th class="num">%</th><th class="num">Медиан</th><th class="num">Амжилт</th><th class="num">Чанар</th>${GRADES.map(k => `<th class="c">${k}</th>`).join('')}</tr>
    ${classes.map(c => { const s = ANA.summary(all.filter(x => x.cls === c)); return `<tr><td><b>${esc(c)}</b></td><td class="num">${s.n}</td><td class="num">${fmtNum(s.mean)}</td><td class="num">${fmtNum(s.meanP)}%</td><td class="num">${fmtNum(s.median)}</td><td class="num">${fmtNum(s.pass)}%</td><td class="num">${fmtNum(s.quality)}%</td>${GRADES.map(k => `<td class="c">${s.grades[k] || ''}</td>`).join('')}</tr>`; }).join('')}
  </table></div>` : ''}
  <h2>Даалгаврын анализ</h2>
  <div class="row no-print" style="margin-bottom:8px"><div class="vtabs" style="margin:0" id="anV">
    <button data-v="0" class="${!st.variant ? 'on' : ''}">Бүх хувилбар</button>${e.variants.map((_, i) => `<button data-v="${i + 1}" class="${st.variant === i + 1 ? 'on' : ''}">Хувилбар ${varName(e, i)}</button>`).join('')}</div></div>
  <div class="tbl-wrap" id="itemTbl"></div>
  <p class="mut small">Гүйцэтгэл (P) — зөв гүйцэтгэсэн хувь: ≥80% хялбар, 40–80% дунд, &lt;40% хүнд. Ялгах чадвар (D) = дээд 27% бүлгийн гүйцэтгэл − доод 27% бүлгийн гүйцэтгэл: ≥0,4 маш сайн, 0,3–0,4 сайн, 0,2–0,3 дунд, &lt;0,2 сул (засварлах шаардлагатай).
  Хувилбар сонговол сонгох даалгаврын хариулт бүрийг хэдэн сурагч сонгосныг (дистрактор анализ) харуулна, <b style="color:var(--ok)">ногоон</b> нь зөв хариулт.</p>
  <h2>Сэдвээр</h2><div class="tbl-wrap" id="topicTbl"></div>
  <h2>Сурагчид</h2><div class="tbl-wrap" id="stTbl"></div>`}`;

  if ($('#anPend')) $('#anPend').onclick = ev => { ev.preventDefault(); App.state.res = Object.assign(App.state.res || {}, { exam: e.id, tab: 'open', cls: st.cls || '' }); App.go('results'); };
  $('#anBack').onclick = () => { st.view = 'classes'; App.refresh(); };
  $('#anE').onchange = ev => { st.exam = ev.target.value; st.cls = ''; st.variant = 0; App.refresh(); };
  $('#anC').onchange = ev => { st.cls = ev.target.value; App.refresh(); };
  $('#anG').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; st.grade = b.dataset.g; st.cls = ''; App.refresh(); };
  $('#anOnly').onchange = ev => { st.onlySel = ev.target.checked; App.refresh(); };
  $('#anSel').onclick = () => pickStudents(allRows.filter(x => !st.grade || gkey(x.cls) === st.grade), st);
  $('#anP').onclick = () => { App.setPageSize('A4 portrait', '12mm'); document.body.classList.add('print-view'); setTimeout(() => window.print(), 200); };
  $('#anX').onclick = () => exportAnalysis(e, rows, filterTitle);
  $('#anR').onclick = () => REPORT.show(e, rows, filterTitle);
  if (!rows.length) return;

  const items = () => {
    const its = ANA.items(e, rows, st.variant);
    const showOpts = !!st.variant;
    $('#itemTbl').innerHTML = `<table class="t"><tr><th>№</th><th>Сэдэв</th><th>Төрөл</th><th class="c">Хариулт</th><th>Гүйцэтгэл (P)</th><th class="c">Ялгах (D)</th>${showOpts ? [0, 1, 2, 3, 4].map(k => `<th class="c">${optL(DB.variantQuestions(e, 0).find(q => q.type === 'mc'), k)}</th>`).join('') : ''}<th class="c">Хоосон</th>${showOpts ? '<th class="c">Давхар</th>' : ''}<th></th></tr>
      ${its.map(it => { if (!it.q) return ''; const [pl, pc] = ANA.pLabel(it.P), [dl, dc] = ANA.dLabel(it.D);
        const keyAns = st.variant ? keyShow(it.q) : '—';
        const groupInfo = it.q.type === 'fill' && it.groupOk.length ? `<div class="mut small">${it.groupOk.map((x, gi) => `${gi + 1}-р нүд: ${fmtNum(pct(x, it.n))}%`).join(', ')}</div>` : '';
        return `<tr><td><b>${it.pos + 1}</b></td><td class="small">${esc([...it.topics].join(', '))}</td><td><span class="badge ${it.q.type}">${TYPE_NAME[it.q.type] || it.q.type}</span></td>
        <td class="c code">${esc(keyAns)}</td>
        <td><div class="row" style="gap:6px;flex-wrap:nowrap"><div class="bar ${it.P >= 80 ? 'g' : it.P >= 40 ? 'y' : 'r'}" style="width:90px"><i style="width:${it.P}%"></i></div><b>${fmtNum(it.P)}%</b> <span class="badge ${pc}">${pl}</span></div>${groupInfo}</td>
        <td class="c">${it.D == null ? '–' : fmtNum(it.D, 2)} <span class="badge ${dc}">${dl}</span></td>
        ${showOpts ? 'ABCDE'.split('').map(L => { const c = it.opts[L] || 0; const isK = it.q.type === 'mc' && L === it.q.answer; return `<td class="c" style="${isK ? 'background:#dcfce7;font-weight:700;color:#166534' : (c / (it.n || 1) > 0.3 ? 'background:#fee2e2' : '')}">${it.q.type === 'mc' && LETTERS.indexOf(L) < it.q.options.length ? c : ''}</td>`; }).join('') : ''}
        <td class="c">${it.blank || ''}</td>${showOpts ? `<td class="c">${it.multi || ''}</td>` : ''}
        <td>${st.variant ? `<button class="btn sm" data-q="${esc(it.q.id)}">Харах</button>` : ''}</td></tr>`; }).join('')}</table>`;
    $('#itemTbl').onclick = ev => { const id = ev.target.dataset.q; if (id) modal(`<div class="qcard">${qPreview(DB.q(id))}</div>`, { wide: true }); };
  };
  items();
  $('#anV').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; st.variant = +b.dataset.v; $$('#anV button').forEach(x => x.classList.toggle('on', x === b)); items(); };

  const tps = ANA.topics(rows);
  $('#topicTbl').innerHTML = `<table class="t"><tr><th>Сэдэв</th><th class="num">Даалгавар×сурагч</th><th class="num">Авсан/Боломжит</th><th>Эзэмшил</th></tr>
    ${tps.map(t => `<tr><td><b>${esc(t.topic)}</b></td><td class="num">${t.n}</td><td class="num">${fmtNum(t.s)} / ${fmtNum(t.max)}</td><td><div class="row" style="gap:6px;flex-wrap:nowrap"><div class="bar ${t.p >= 70 ? 'g' : t.p >= 50 ? 'y' : 'r'}" style="width:160px"><i style="width:${t.p}%"></i></div><b>${fmtNum(t.p)}%</b></div></td></tr>`).join('')}</table>`;

  const stTable = () => {
    const sorted = [...rows].sort(st.sort === 'name' ? (a, b) => collator.compare(a.name, b.name) : st.sort === 'cls' ? (a, b) => byClass(a.cls, b.cls) || b.p - a.p : (a, b) => b.p - a.p);
    const tp = [...new Set(e.variants.flat().map(id => (DB.q(id) || {}).topic).filter(Boolean))];
    $('#stTbl').innerHTML = `<table class="t"><tr><th class="c"><input type="checkbox" id="selAll" title="Бүгдийг чагтлах" ${sorted.length && sorted.every(x => st.sel.has(x.code)) ? 'checked' : ''}></th><th>Байр</th><th>Код</th><th data-s="name" style="cursor:pointer">Нэр ⇅</th><th data-s="cls" style="cursor:pointer">Анги ⇅</th><th class="c">Хув.</th><th class="num" data-s="p" style="cursor:pointer">Оноо ⇅</th><th class="num">%</th><th class="c">Үнэлгээ</th>${tp.map(t => `<th class="num small">${esc(t)}</th>`).join('')}</tr>
      ${sorted.map((x, i) => { const byT = {}; x.qs.forEach((q, k) => { const o = byT[q.topic] = byT[q.topic] || [0, 0]; o[0] += x.g.details[k].s; o[1] += +q.points; });
        return `<tr data-c="${esc(x.code)}" style="cursor:pointer"><td class="c"><input type="checkbox" data-sel="${esc(x.code)}" ${st.sel.has(x.code) ? 'checked' : ''}></td><td>${i + 1}</td><td class="code">${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.cls)}</td><td class="c">${x.variant}</td>
        <td class="num"><b>${fmtNum(x.score)}</b></td><td class="num">${fmtNum(x.p)}%</td><td class="c"><span class="badge ${x.p >= 70 ? 'easy' : x.p >= 60 ? 'mid' : 'hard'}">${letterGrade(x.p)}</span></td>
        ${tp.map(t => `<td class="num small">${byT[t] ? fmtNum(pct(byT[t][0], byT[t][1]), 0) + '%' : '–'}</td>`).join('')}</tr>`; }).join('')}</table>`;
    $('#stTbl').onclick = ev => {
      if (ev.target.id === 'selAll') { sorted.forEach(x => ev.target.checked ? st.sel.add(x.code) : st.sel.delete(x.code)); stTable(); selInfo(); return; }
      if (ev.target.dataset.sel) { const c = ev.target.dataset.sel; ev.target.checked ? st.sel.add(c) : st.sel.delete(c); selInfo(); return; }
      const s = ev.target.dataset.s; if (s) { st.sort = s; stTable(); return; }
      const tr = ev.target.closest('tr[data-c]'); if (tr) { const x = rows.find(y => y.code === tr.dataset.c); resultPopup(x, e, () => editResult(x.r)); }
    };
  };
  const selInfo = () => {
    const b = $('#anSel'); if (b) b.innerHTML = `☑ Сурагч сонгох${st.sel.size ? ` <b>(${st.sel.size})</b>` : ''}`;
    const o = $('#anOnly'); if (o) { o.disabled = !st.sel.size; o.closest('.pill').classList.toggle('dis', !st.sel.size); }
  };
  stTable();

  // Графикууд
  const C = (id, cfg) => { const el = $('#' + id); if (el) App.charts.push(new Chart(el, Object.assign({ options: {} }, cfg, { options: Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }, cfg.options || {}) }))); };
  C('chG', { type: 'bar', data: { labels: GRADES.map((k, i) => `${k} (${gradeRange(i)})`), datasets: [{ data: GRADES.map(k => S.grades[k]), backgroundColor: GRADE_COL }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  const bins = 10, mx = S.maxPts || 1, hist = new Array(bins).fill(0);
  rows.forEach(x => hist[Math.min(bins - 1, Math.floor(x.score / mx * bins))]++);
  C('chH', { type: 'bar', data: { labels: hist.map((_, i) => `${fmtNum(mx * i / bins, 0)}–${fmtNum(mx * (i + 1) / bins, 0)}`), datasets: [{ data: hist, backgroundColor: '#2f5597' }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
  if (classes.length > 1 && !st.cls) {
    const ss = classes.map(c => ANA.summary(all.filter(x => x.cls === c)));
    C('chC', { type: 'bar', data: { labels: classes, datasets: [{ label: 'Гүйцэтгэл %', data: ss.map(s => round1(s.meanP)), backgroundColor: '#2f5597' }, { label: 'Амжилт %', data: ss.map(s => s.pass), backgroundColor: '#16a34a' }, { label: 'Чанар %', data: ss.map(s => s.quality), backgroundColor: '#f0b429' }] },
      options: { plugins: { legend: { display: true, position: 'bottom' } }, scales: { y: { beginAtZero: true, max: 100 } } } });
  }
  C('chT', { type: 'bar', data: { labels: tps.map(t => t.topic), datasets: [{ data: tps.map(t => round1(t.p)), backgroundColor: tps.map(t => t.p >= 70 ? '#16a34a' : t.p >= 50 ? '#f0b429' : '#dc2626') }] }, options: { indexAxis: 'y', scales: { x: { beginAtZero: true, max: 100 } } } });
  const vv = e.variants.map((_, i) => rows.filter(x => x.variant === i + 1));
  C('chV', { type: 'bar', data: { labels: e.variants.map((_, i) => `Хув. ${i + 1} (${vv[i].length})`), datasets: [{ data: vv.map(a => round1(mean(a.map(x => x.p)))), backgroundColor: '#7c3aed' }] }, options: { scales: { y: { beginAtZero: true, max: 100 } } } });
};

function studentDetail(x) {
  modal(`<h2>${esc(x.name)} <span class="mut">${esc(x.cls)} · ${esc(x.code)} · Хувилбар ${x.variant}</span></h2>
    <div class="score-big">${fmtNum(x.score)}<span class="mut" style="font-size:16px">/${fmtNum(x.max)} · ${fmtNum(x.p)}% · ${letterGrade(x.p)}</span></div>
    <table class="t" style="margin-top:10px"><tr><th>№</th><th>Сэдэв</th><th class="c">Хариулт</th><th class="c">Зөв</th><th class="num">Оноо</th></tr>
    ${x.qs.map((q, i) => { const d = x.g.details[i]; return `<tr style="background:${d.ok ? '#f0fdf4' : d.s > 0 ? '#fffbeb' : '#fef2f2'}"><td>${i + 1}</td><td class="small">${esc(q.topic)}</td><td class="c code">${esc(x.r.answers[i] || '–')}</td><td class="c code">${esc(q.answer)}</td><td class="num">${fmtNum(d.s)}/${fmtNum(+q.points)}</td></tr>`; }).join('')}</table>`, { wide: true });
}

/* Анализд оруулах сурагчдыг ангиар нь бүлэглэн чагтлах цонх */
function pickStudents(list, st) {
  const sel = new Set(st.sel);
  const byCls = {};
  list.forEach(x => (byCls[x.cls] = byCls[x.cls] || []).push(x));
  const clsList = Object.keys(byCls).sort(byClass);
  const m = modal(`<h2>Анализд оруулах сурагчид</h2>
    <div class="row"><input type="search" id="psQ" placeholder="Нэр эсвэл кодоор хайх" class="grow">
      <button class="btn sm" id="psAll">Бүгдийг</button><button class="btn sm" id="psNone">Цэвэрлэх</button></div>
    <div id="psList" style="max-height:58vh;overflow:auto;margin-top:10px"></div>
    <div class="row end" style="margin-top:12px"><span class="mut" id="psCnt"></span><button class="btn pri" id="psOk">Анализ харах</button></div>`, { wide: true });
  const E = q => $(q, m.el);
  const draw = () => {
    const q = E('#psQ').value.trim().toLowerCase();
    E('#psList').innerHTML = clsList.map(c => {
      const xs = byCls[c].filter(x => !q || (x.name + ' ' + x.code).toLowerCase().includes(q)).sort((a, b) => collator.compare(a.name, b.name));
      if (!xs.length) return '';
      const allOn = xs.every(x => sel.has(x.code));
      return `<div class="card" style="padding:10px;margin-bottom:8px"><label class="chk" style="font-weight:700"><input type="checkbox" data-cls="${esc(c)}" ${allOn ? 'checked' : ''}> ${esc(c)} <span class="mut">(${xs.length})</span></label>
        <div class="ps-grid">${xs.map(x => `<label class="pill"><input type="checkbox" data-code="${esc(x.code)}" ${sel.has(x.code) ? 'checked' : ''}> ${esc(x.name)} <span class="mut">${fmtNum(x.p, 0)}%</span></label>`).join('')}</div></div>`;
    }).join('') || '<div class="empty">Олдсонгүй</div>';
    E('#psCnt').textContent = sel.size + ' сурагч сонгосон';
  };
  draw();
  E('#psQ').oninput = draw;
  E('#psList').onchange = ev => {
    const t = ev.target;
    if (t.dataset.code) t.checked ? sel.add(t.dataset.code) : sel.delete(t.dataset.code);
    if (t.dataset.cls) byCls[t.dataset.cls].forEach(x => t.checked ? sel.add(x.code) : sel.delete(x.code));
    draw();
  };
  E('#psAll').onclick = () => { list.forEach(x => sel.add(x.code)); draw(); };
  E('#psNone').onclick = () => { sel.clear(); draw(); };
  E('#psOk').onclick = () => { st.sel = sel; st.onlySel = sel.size > 0; st.cls = ''; m.close(); App.refresh(); };
}

function exportAnalysis(e, rows, title) { REPORT.excel(e, rows, title); }

/* ============================================================ ТОХИРГОО */
Pages.settings = v => {
  const S = DB.data.settings;
  const size = new Blob([localStorage.getItem(DB_KEY) || '']).size;
  v.innerHTML = pageHead('Тохиргоо', 'Сургуулийн мэдээлэл, Supabase синк, нөөцлөлт.') + `
  <div class="card"><h3>Ерөнхий</h3><div class="row">
    <label class="f grow">Сургуулийн нэр (хуудсан дээр хэвлэгдэнэ)<input type="text" id="sS" value="${esc(S.school)}"></label>
    <label class="f grow">Багш<input type="text" id="sT" value="${esc(S.teacher)}"></label></div>
    <div class="row" style="margin-top:10px"><label class="f grow">Батлах хүн (материалын баруун дээд буланд, хоосон бол гарахгүй)<input type="text" id="sAp" value="${esc(S.approver || '')}" placeholder="М.Баянбулаг"></label>
    <label class="f grow">Батлах хүний албан тушаал (заавал биш)<input type="text" id="sApT" value="${esc(S.approverTitle || '')}" placeholder="Сургалтын менежер"></label></div>
    <div class="row" style="margin-top:10px"><label class="f">Амжилтын босго (%)<input type="number" id="sP" value="${S.passPct}" style="width:90px"></label>
    <label class="f">Чанарын босго (%)<input type="number" id="sQ" value="${S.qualityPct}" style="width:90px"></label>
    <label class="chk"><input type="checkbox" id="sN" ${S.printNames ? 'checked' : ''}> Хариултын хуудсанд нэрийг анхдагчаар хэвлэх</label></div>
    <div class="row end" style="margin-top:10px"><button class="btn pri" id="sOk">Хадгалах</button></div></div>
  <div class="card" id="sbCard"><h3>☁ Supabase синк (компьютер ↔ утас автоматаар)</h3>
    <p class="mut">Холбогдсон бол утсаар уншуулсан үр дүн, сурагч, шалгалт бүх төхөөрөмжид шууд гарна. Компьютер, утас хоёр дээр <b>ижил бүртгэлээр</b> нэвтэрнэ.
    Тохируулах заавар: README.md файлын "Supabase" хэсэг.</p>
    <div class="row"><label class="f grow">Project URL<input type="text" id="sbUrl" value="${esc(Sync.cfg().url)}" placeholder="https://xxxx.supabase.co"></label>
    <label class="f grow">Publishable (эсвэл anon public) key<input type="text" id="sbKey" value="${esc(Sync.cfg().key)}" placeholder="sb_publishable_... эсвэл eyJhbGciOi..."></label>
    <button class="btn" id="sbSave">Холбох</button></div>
    <div id="sbAuth" style="margin-top:12px"></div></div>
  <div class="card"><h3>Өгөгдөл шилжүүлэх / нөөцлөх</h3>
    <p class="mut">Бүх өгөгдөл зөвхөн энэ төхөөрөмжийн браузерт хадгалагдана (${fmtNum(size / 1024, 0)} КБ). Компьютер ↔ утас хооронд шилжүүлэх, нөөцлөхдөө файл ашиглана.
    "Нэгтгэх" горим нь өгөгдлийг давхардуулахгүйгээр нэмнэ (утсаар уншуулсан үр дүнг компьютерт нэгтгэхэд тохиромжтой).</p>
    <div class="row"><button class="btn pri" id="bkOut">💾 Нөөц файл татах</button>
    <label class="btn">📂 Нөөц файл оруулах (нэгтгэх)<input type="file" id="bkIn" accept=".json" hidden></label>
    <label class="btn bad">Нөөц файлаар бүрэн солих<input type="file" id="bkRep" accept=".json" hidden></label></div></div>
  <div class="card"><h3>Сан</h3><div class="row">
    <button class="btn" id="seed">Анхны физикийн санг сэргээх</button>
    <button class="btn bad" id="delRes">Бүх үр дүнг устгах</button>
    <button class="btn bad" id="delAll">Бүх өгөгдлийг устгах</button></div></div>`;
  $('#sOk').onclick = () => {
    Object.assign(S, { approver: $('#sAp').value.trim(), approverTitle: $('#sApT').value.trim(), school: $('#sS').value.trim(), teacher: $('#sT').value.trim(), passPct: +$('#sP').value || 60, qualityPct: +$('#sQ').value || 70, printNames: $('#sN').checked });
    DB.save(); toast('Хадгаллаа');
  };
  const sbAuth = () => {
    const el = $('#sbAuth'); if (!el) return;
    if (!Sync.client) { el.innerHTML = '<span class="mut">Холбогдоогүй байна.</span>'; return; }
    if (Sync.user) {
      el.innerHTML = `<div class="row"><span>✅ Нэвтэрсэн: <b>${esc(Sync.user.email)}</b> · Төлөв: <b>${esc({ idle: 'синк хийгдсэн', busy: 'синк хийж байна', err: 'алдаа — ' + Sync.lastErr, login: 'нэвтрээгүй', off: 'унтраалттай' }[Sync.status] || Sync.status)}</b></span>
        <div class="grow"></div><button class="btn sm pri" id="sbSync">🔄 Одоо синк хийх</button><button class="btn sm" id="sbFull">Бүгдийг дахин илгээх</button><button class="btn sm bad" id="sbOut">Гарах</button></div>`;
      $('#sbSync').onclick = async () => { await Sync.syncNow(); toast(Sync.status === 'err' ? 'Алдаа: ' + esc(Sync.lastErr) : 'Синк хийгдлээ', Sync.status === 'err' ? 'err' : 'ok'); sbAuth(); };
      $('#sbFull').onclick = async () => { await Sync.resetMeta(); toast('Дахин синк хийлээ'); sbAuth(); };
      $('#sbOut').onclick = async () => { await Sync.signOut(); sbAuth(); };
    } else {
      el.innerHTML = `<div class="row"><label class="f">Имэйл<input type="text" id="sbE" autocomplete="username"></label>
        <label class="f">Нууц үг<input type="password" id="sbP" autocomplete="current-password"></label>
        <button class="btn pri" id="sbIn">Нэвтрэх</button><button class="btn" id="sbUp">Шинээр бүртгүүлэх</button></div>
        <p class="mut small">Анх удаа: "Шинээр бүртгүүлэх" → имэйлээр ирсэн баталгаажуулах холбоосыг дарна → энд нэвтэрнэ.</p>`;
      const go = async up => {
        const e = $('#sbE').value.trim(), p = $('#sbP').value;
        if (!e || p.length < 6) return toast('Имэйл, 6+ тэмдэгт нууц үг оруулна уу', 'warn');
        try {
          if (up) { const d = await Sync.signUp(e, p); toast(d.session ? 'Бүртгэгдлээ' : 'Имэйлээ шалгаж баталгаажуулна уу', 'ok', 6000); }
          else { await Sync.signIn(e, p); toast('Нэвтэрлээ — синк хийж байна'); }
        } catch (err) { toast('Алдаа: ' + esc(err.message), 'err', 6000); }
        setTimeout(sbAuth, 800);
      };
      $('#sbIn').onclick = () => go(false); $('#sbUp').onclick = () => go(true);
    }
  };
  sbAuth();
  $('#sbSave').onclick = async () => {
    const u = $('#sbUrl').value.trim(), k = $('#sbKey').value.trim();
    if (u && !/^https:\/\/.+/.test(u)) return toast('URL https://-ээр эхэлнэ', 'warn');
    let role = ''; try { role = JSON.parse(atob((k.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch (e) {}
    if (role === 'service_role' || /^sb_secret_/.test(k)) return toast('service_role түлхүүр биш, anon public түлхүүрийг оруулна уу!', 'err', 6000);
    Sync.saveCfg(u, k); await Sync.init(); toast(u ? 'Холбогдлоо' : 'Салгалаа'); sbAuth();
  };
  $('#bkOut').onclick = () => downloadBlob(new Blob([DB.exportJSON()], { type: 'application/json' }), `shalgalt_noots_${new Date().toISOString().slice(0, 10)}.json`);
  const imp = mode => async ev => {
    const f = ev.target.files[0]; if (!f) return;
    if (mode === 'replace' && !confirmBox('Одоогийн бүх өгөгдлийг файлын өгөгдлөөр солих уу?')) return;
    try { DB.importJSON(await f.text(), mode); toast('Амжилттай'); App.refresh(); } catch (err) { toast('Алдаа: ' + esc(err.message), 'err'); }
  };
  $('#bkIn').onchange = imp('merge'); $('#bkRep').onchange = imp('replace');
  $('#seed').onclick = () => { const n = DB.seedDefault(); toast(n ? n + ' асуулт сэргээгдлээ' : 'Анхны сан бүрэн байна'); };
  $('#delRes').onclick = () => { if (confirmBox('Бүх шалгалтын бүх үр дүнг устгах уу?')) { DB.data.results = []; DB.save(); toast('Устгалаа'); } };
  $('#delAll').onclick = () => { if (confirmBox('Сурагч, асуулт, шалгалт, үр дүн БҮГДИЙГ устгах уу? Буцаах боломжгүй!')) { localStorage.removeItem(DB_KEY); DB.load(); App.go('home'); } };
};

document.addEventListener('DOMContentLoaded', () => App.init());
