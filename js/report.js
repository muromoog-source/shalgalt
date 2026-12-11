/* Шалгалтын дүгнэлт: нэг нүүр A4 PDF (графиктай) ба нэг хуудастай цэгцтэй Excel */
const REPORT = {
  /* Дүгнэлтийн өгөгдөл: rows = ANA.rows()-ийн шүүсэн хэсэг */
  data(e, rows, title) {
    const S = ANA.summary(rows), set = DB.data.settings;
    const classes = [...new Set(rows.map(x => x.cls))].sort(byClass);
    const items = ANA.items(e, rows, 0).filter(it => it.q && it.n);
    const topics = ANA.topics(rows);
    // нэг хувилбар дотор хамгийн их сонгосон буруу хариулт (сонгох даалгавар)
    const wrongTop = it => {
      if (it.q.type !== 'mc') return '';
      const cnt = {};
      rows.forEach(x => { const q = x.qs[it.pos], a = x.r.answers[it.pos]; if (q && q.type === 'mc' && a && a !== '*' && a !== q.answer) { const k = optL(q, LETTERS.indexOf(a)); cnt[k] = (cnt[k] || 0) + 1; } });
      const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      return best && best[1] >= Math.max(2, it.n * 0.25) ? `${best[0]} (${Math.round(best[1] / it.n * 100)}%)` : '';
    };
    const attnQ = items.filter(it => it.P < 50 || (it.D != null && it.D < 0.2)).map(it => {
      const why = [];
      if (it.P < 40) why.push('хүнд'); else if (it.P < 50) why.push('гүйцэтгэл бага');
      if (it.D != null && it.D < 0) why.push('ялгах чадвар сөрөг — түлхүүрийг шалга');
      else if (it.D != null && it.D < 0.2) why.push('ялгах чадвар сул');
      const w = wrongTop(it); if (w) why.push('ихэнх нь ' + w + ' сонгосон');
      return { pos: it.pos + 1, topic: [...it.topics].join(', '), type: TYPE_NAME[it.q.type] || it.q.type, P: it.P, D: it.D, why: why.join('; ') };
    }).sort((a, b) => a.P - b.P);
    const attnT = topics.filter(t => t.p < 60);
    const strong = topics.filter(t => t.p >= 75).sort((a, b) => b.p - a.p);
    const clsS = classes.map(c => Object.assign({ cls: c }, ANA.summary(rows.filter(x => x.cls === c))));
    const vS = e.variants.map((_, i) => { const a = rows.filter(x => x.variant === i + 1); return { name: varName(e, i), n: a.length, p: mean(a.map(x => x.p)) }; });
    const pend = rows.filter(x => x.g.details.some(d => d.pending)).length;
    // дүгнэлт, зөвлөмж
    const conc = [];
    conc.push(`${S.n} сурагч шалгалт өгч, дундаж гүйцэтгэл ${fmtNum(S.meanP)}% (${fmtNum(S.mean)}/${fmtNum(S.maxPts)} оноо), амжилт ${fmtNum(S.pass)}%, чанар ${fmtNum(S.quality)}% байна.`);
    const hi = GRADES.slice(0, 3).reduce((a, k) => a + S.grades[k], 0), lo = GRADES.slice(-2).reduce((a, k) => a + S.grades[k], 0);
    conc.push(`VI–VIII дүнтэй ${hi} (${pct(hi, S.n)}%), I–II дүнтэй ${lo} (${pct(lo, S.n)}%) сурагч байна.`);
    if (strong.length) conc.push(`Сайн эзэмшсэн сэдэв: ${strong.slice(0, 3).map(t => `${t.topic} (${fmtNum(t.p, 0)}%)`).join(', ')}.`);
    if (attnT.length) conc.push(`Анхаарах сэдэв: ${attnT.slice(0, 3).map(t => `${t.topic} (${fmtNum(t.p, 0)}%)`).join(', ')} — давтлага, нэмэлт дасгал хийх.`);
    if (attnQ.length) conc.push(`${attnQ.length} даалгаврын гүйцэтгэл бага эсвэл ялгах чадвар сул (${attnQ.slice(0, 6).map(q => q.pos).join(', ')}-р даалгавар) — ойлголтыг дахин тайлбарлах, даалгаврын томъёоллыг хянах.`);
    if (clsS.length > 1) { const s = [...clsS].sort((a, b) => b.meanP - a.meanP); conc.push(`Ангиудаас хамгийн өндөр ${s[0].cls} (${fmtNum(s[0].meanP)}%), хамгийн бага ${s[s.length - 1].cls} (${fmtNum(s[s.length - 1].meanP)}%).`); }
    if (pend) conc.push(`${pend} сурагчийн задгай даалгаврын оноо оруулаагүй тул 0 гэж тооцсон.`);
    return { e, rows, title, S, set, classes, items, topics, attnQ, attnT, clsS, vS, conc, pend };
  },

  /* Chart.js-ээр зураг (PNG) үүсгэх — хэвлэлтэд найдвартай */
  chartImg(cfg, wmm, hmm) {
    const k = 4.2, host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-5000px;top:0;';
    const cv = document.createElement('canvas'); cv.width = Math.round(wmm * k); cv.height = Math.round(hmm * k);
    cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
    host.appendChild(cv); document.body.appendChild(host);
    const valLabels = { id: 'vl', afterDatasetsDraw(ch) {
      const { ctx } = ch; ctx.save(); ctx.font = 'bold 11px Arial'; ctx.fillStyle = '#222'; ctx.textAlign = 'center';
      ch.data.datasets.forEach((ds, di) => { if (ds.noLabel) return; ch.getDatasetMeta(di).data.forEach((el, i) => {
        const v = ds.data[i]; if (v == null || v === 0 && ds.hideZero) return;
        const t = ds.fmt ? ds.fmt(v) : String(v);
        if (ch.options.indexAxis === 'y') { ctx.textAlign = 'left'; ctx.fillText(t, el.x + 4, el.y + 4); } else ctx.fillText(t, el.x, el.y - 4);
      }); });
      ctx.restore(); } };
    const ch = new Chart(cv, Object.assign({}, cfg, { plugins: [valLabels], options: Object.assign({ animation: false, responsive: false, devicePixelRatio: 2,
      plugins: { legend: { display: false } }, layout: { padding: { top: 16, right: 30 } } }, cfg.options || {}) }));
    const url = cv.toDataURL('image/png'); ch.destroy(); host.remove();
    return `<img src="${url}" style="width:${wmm}mm;height:${hmm}mm">`;
  },

  /* Нэг нүүр A4 дүгнэлтийн HTML */
  pageHtml(R) {
    const { e, S, set } = R, f = x => fmtNum(x);
    const gImg = this.chartImg({ type: 'bar', data: { labels: GRADES.map((k, i) => [k, gradeRange(i)]), datasets: [{ data: GRADES.map(k => S.grades[k]), backgroundColor: GRADE_COL, hideZero: true,
      fmt: v => `${v} (${fmtNum(pct(v, S.n), 0)}%)` }] }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grace: '12%' }, x: { ticks: { font: { size: 11, weight: 'bold' } } } } } }, 92, 45);
    const T = R.topics.slice().sort((a, b) => b.p - a.p).slice(0, 10);
    const tImg = this.chartImg({ type: 'bar', data: { labels: T.map(t => t.topic.length > 26 ? t.topic.slice(0, 25) + '…' : t.topic), datasets: [{ data: T.map(t => round1(t.p)), backgroundColor: T.map(t => t.p >= 75 ? '#16a34a' : t.p >= 60 ? '#65a30d' : t.p >= 45 ? '#f0b429' : '#dc2626'), fmt: v => v + '%' }] },
      options: { indexAxis: 'y', scales: { x: { beginAtZero: true, max: 112, ticks: { stepSize: 25, callback: v => v <= 100 ? v : '' } }, y: { ticks: { font: { size: 10 } } } } } }, 92, 45);
    const I = R.items;
    const iImg = this.chartImg({ type: 'bar', data: { labels: I.map(it => it.pos + 1), datasets: [
      { type: 'bar', label: 'Гүйцэтгэл %', data: I.map(it => round1(it.P)), backgroundColor: I.map(it => it.P >= 80 ? '#16a34a' : it.P >= 50 ? '#7fb3e0' : it.P >= 40 ? '#f0b429' : '#dc2626'), yAxisID: 'y', fmt: v => Math.round(v), order: 2 },
      { type: 'line', label: 'Ялгах чадвар (D)', data: I.map(it => it.D == null ? null : Math.round(it.D * 100) / 100), borderColor: '#7c3aed', backgroundColor: '#7c3aed', pointRadius: 2.5, borderWidth: 1.5, yAxisID: 'y2', noLabel: true, order: 1 }] },
      options: { plugins: { legend: { display: true, position: 'top', labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { y: { beginAtZero: true, max: 112, title: { display: true, text: 'Гүйцэтгэл %' }, ticks: { callback: v => v <= 100 ? v : '' } }, y2: { position: 'right', min: -0.4, max: 1, grid: { display: false }, title: { display: true, text: 'D' } }, x: { title: { display: true, text: 'Даалгаврын дугаар' } } } } }, 188, 46);
    const many = R.clsS.length > 1;
    const cData = many ? R.clsS : R.vS.filter(v => v.n);
    const cImg = cData.length ? this.chartImg(many
      ? { type: 'bar', data: { labels: R.clsS.map(c => c.cls), datasets: [{ label: 'Гүйцэтгэл %', data: R.clsS.map(c => round1(c.meanP)), backgroundColor: '#2f5597', fmt: v => Math.round(v) }, { label: 'Амжилт %', data: R.clsS.map(c => c.pass), backgroundColor: '#16a34a', fmt: v => Math.round(v) }, { label: 'Чанар %', data: R.clsS.map(c => c.quality), backgroundColor: '#f0b429', fmt: v => Math.round(v) }] },
          options: { plugins: { legend: { display: true, position: 'top', labels: { boxWidth: 10, font: { size: 10 } } } }, scales: { y: { beginAtZero: true, max: 112, ticks: { callback: v => v <= 100 ? v : '' } } } } }
      : { type: 'bar', data: { labels: cData.map(v => `${v.name} (${v.n})`), datasets: [{ data: cData.map(v => round1(v.p)), backgroundColor: '#7c3aed', fmt: v => v + '%' }] }, options: { scales: { x: { ticks: { maxRotation: 0, font: { size: 10 } } }, y: { beginAtZero: true, max: 112, ticks: { callback: v => v <= 100 ? v : '' } } } } }, 92, 36) : '';
    const kpi = [[S.n, 'сурагч'], [`${f(S.mean)}<small>/${f(S.maxPts)}</small>`, 'дундаж оноо'], [f(S.meanP) + '%', 'гүйцэтгэл'], [f(S.median), 'медиан'], [f(S.sd), 'ст. хазайлт'],
      [`${f(S.min)}–${f(S.max)}`, 'бага–их'], [f(S.pass) + '%', `амжилт ≥${set.passPct}%`], [f(S.quality) + '%', `чанар ≥${set.qualityPct}%`]];
    const tq = R.attnT.slice(0, 6), qq = R.attnQ.slice(0, 7);
    const lvl = p => p >= 75 ? 'g' : p >= 60 ? 'y' : 'r';
    return `<div class="page report">
      <div class="rp-head"><div><div class="rp-school">${esc(set.school || '')}</div><h1>ШАЛГАЛТЫН ДҮГНЭЛТ</h1>
        <div class="rp-exam">${esc(e.name)}</div><div class="rp-sub">${esc(R.title)} · ${e.variants.length} хувилбар · ${R.items.length} даалгавар</div></div>
        <div class="rp-date">${new Date().toLocaleDateString('mn-MN')}${set.teacher ? `<br>Багш: ${esc(set.teacher)}` : ''}</div></div>
      <div class="rp-kpi">${kpi.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      <div class="rp-row"><div class="rp-box"><h3>Дүнгийн тархалт (I–VIII)</h3>${gImg}</div><div class="rp-box"><h3>Сэдвийн эзэмшил (%)</h3>${tImg}</div></div>
      <div class="rp-box"><h3>Даалгавар бүрийн гүйцэтгэл ба ялгах чадвар</h3>${iImg}</div>
      <div class="rp-row">
        <div class="rp-box"><h3>⚠ Анхаарах бүлэг сэдэв</h3>${tq.length ? `<table class="rp-t"><tr><th>Сэдэв</th><th>Эзэмшил</th></tr>${tq.map(t => `<tr><td>${esc(t.topic)}</td><td class="rp-bar"><i class="${lvl(t.p)}" style="width:${Math.max(2, t.p)}%"></i><b>${fmtNum(t.p, 0)}%</b></td></tr>`).join('')}</table>` : '<p class="rp-ok">Бүх сэдвийн эзэмшил 60%-иас дээш.</p>'}
          ${cImg ? `<h3 style="margin-top:2mm">${many ? 'Ангиудын харьцуулалт' : 'Хувилбараар гүйцэтгэл'}</h3>${cImg}` : ''}</div>
        <div class="rp-box"><h3>⚠ Анхаарах даалгавар</h3>${qq.length ? `<table class="rp-t"><tr><th>№</th><th>Сэдэв</th><th>P</th><th>D</th><th>Шалтгаан</th></tr>${qq.map(q => `<tr><td class="c"><b>${q.pos}</b></td><td>${esc(q.topic)}</td><td class="c ${lvl(q.P + 15)}t">${fmtNum(q.P, 0)}%</td><td class="c">${q.D == null ? '–' : fmtNum(q.D, 2)}</td><td class="sm">${esc(q.why)}</td></tr>`).join('')}</table>${R.attnQ.length > qq.length ? `<p class="sm">… бас ${R.attnQ.length - qq.length} даалгавар</p>` : ''}` : '<p class="rp-ok">Бүх даалгаврын гүйцэтгэл, ялгах чадвар хэвийн.</p>'}</div>
      </div>
      <div class="rp-box rp-conc"><h3>Дүгнэлт, зөвлөмж</h3><ul>${R.conc.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
      <div class="rp-foot"><span>P — зөв гүйцэтгэсэн хувь (&lt;40% хүнд). D — дээд, доод 27% бүлгийн зөрүү (&lt;0,2 сул). Дүн: VIII ≥90%, VII ≥80%, … II ≥30%, I &lt;30%.</span><span>Дүгнэсэн: ____________ ${esc(set.teacher || '')}</span></div>
    </div>`;
  },

  /* Харуулах + хэвлэх (PDF болгон хадгалах) */
  show(e, rows, title) {
    if (!rows.length) return toast('Үр дүн алга', 'warn');
    const R = this.data(e, rows, title), html = this.pageHtml(R);
    const m = modal(`<div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">Шалгалтын дүгнэлт</h2>
      <div class="row tight"><button class="btn pri" id="rpPrint">🖨 PDF болгох / хэвлэх</button><button class="btn" id="rpX">📤 Excel</button></div></div>
      <p class="mut small" style="margin-top:0">Хэвлэх цонхонд «Destination: Save as PDF» (PDF болгож хадгалах) сонгоно. Цаас A4, Margins — None.</p>
      <div class="rp-prev">${html}</div>`, { wide: true });
    // дүгнэлт хэсэг багтахгүй бол үсгийг багасгах (нэг нүүрт багтаах)
    const pg = $('.rp-prev .page.report', m.el), cc = $('.rp-conc', pg);
    for (let fs = 8.6; fs > 6.4 && (cc.scrollHeight > cc.clientHeight + 1 || pg.scrollHeight > pg.clientHeight + 1); fs -= 0.3) { cc.style.fontSize = fs + 'pt'; pg.querySelectorAll('.rp-t').forEach(t => { t.style.fontSize = Math.min(7.6, fs) + 'pt'; }); }
    $('#rpPrint', m.el).onclick = () => {
      const root = $('#printRoot'); root.innerHTML = pg.outerHTML;
      document.body.classList.remove('print-view');
      App.setPageSize('A4 portrait');
      const done = () => { root.innerHTML = ''; window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      setTimeout(() => window.print(), 250);
    };
    $('#rpX', m.el).onclick = () => this.excel(e, rows, title);
  },

  /* Нэг хуудастай цэгцтэй Excel */
  excel(e, rows, title) {
    if (!rows.length) return toast('Үр дүн алга', 'warn');
    const R = this.data(e, rows, title), S = R.S, set = R.set;
    const nQ = Math.max(...e.variants.map(v => v.length));
    const NC = Math.max(8 + nQ, 16);                 // баганын тоо
    const L = XLSXS.colName, last = L(NC - 1);
    const out = [], merges = [], heights = {};
    const row = (cells, h) => { out.push(cells); if (h) heights[out.length] = h; return out.length; };
    const merge = (r, c1, c2, r2) => { if (c2 > c1 || (r2 && r2 > r)) merges.push(`${L(c1)}${r}:${L(c2)}${r2 || r}`); };
    const lv = (p, n) => (p >= 75 ? 'good' : p >= 50 ? 'mid' : 'bad') + (n ? 'n' : '');
    const sec = t => { const r = row([{ v: t, s: 'sec' }, ...Array(NC - 1).fill({ v: '', s: 'sec' })], 18); merge(r, 0, NC - 1); };
    const blank = () => row([]);

    let r = row([{ v: `${e.name} — шалгалтын дүгнэлт`, s: 'title' }], 24); merge(r, 0, NC - 1);
    r = row([{ v: [set.school, title, `${e.variants.length} хувилбар, ${R.items.length} даалгавар`, 'Огноо: ' + new Date().toLocaleDateString('mn-MN'), set.teacher ? 'Багш: ' + set.teacher : ''].filter(Boolean).join('   ·   '), s: 'sub' }]); merge(r, 0, NC - 1);
    blank();
    // 1. Ерөнхий үзүүлэлт (зүүн) ба дүнгийн тархалт (баруун)
    sec('1. ЕРӨНХИЙ ҮЗҮҮЛЭЛТ  ·  ДҮНГИЙН ТАРХАЛТ (I–VIII)');
    const kpi = [['Шалгалт өгсөн сурагч', S.n, 'int'], ['Дундаж оноо (' + S.maxPts + '-аас)', round1(S.mean), 'kv'], ['Гүйцэтгэл %', round1(S.meanP), 'kv'], ['Медиан', S.median, 'kv'],
      ['Стандарт хазайлт', round1(S.sd), 'kv'], [`Амжилт % (≥${set.passPct}%)`, S.pass, 'kv'], [`Чанар % (≥${set.qualityPct}%)`, S.quality, 'kv']];
    const G0 = 9;   // тархалтын эхний багана (J)
    kpi.forEach(([k, v, s], i) => {
      const cells = [{ v: k, s: 'kl' }, { v: '', s: 'kl' }, { v: '', s: 'kl' }, { v, s: s === 'int' ? 'kv' : s }, { v: '', s: 'kv' }];
      while (cells.length < G0) cells.push(null);
      if (i === 0) GRADES.forEach((g, gi) => { cells[G0 + gi] = { v: g, s: 'h' }; });
      if (i === 1) GRADES.forEach((g, gi) => { cells[G0 + gi] = { v: gradeRange(gi), s: 'c' }; });
      if (i === 2) GRADES.forEach((g, gi) => { cells[G0 + gi] = { v: S.grades[g], s: 'bc' }; });
      if (i === 3) GRADES.forEach((g, gi) => { cells[G0 + gi] = { v: pct(S.grades[g], S.n), s: gi < 3 ? 'goodn' : gi < 5 ? 'midn' : 'badn' }; });
      if (i <= 3) cells[G0 - 1] = { v: ['Дүн', 'Хувь', 'Сурагч', 'Эзлэх %'][i], s: 'hl' };
      const rr = row(cells); merge(rr, 0, 2); merge(rr, 3, 4);
    });
    blank();
    // 2. Ангиудаар
    if (R.clsS.length > 1) {
      sec('2. АНГИУДААР');
      row(['Анги', 'Сурагч', 'Дундаж', 'Гүйцэтгэл %', 'Медиан', 'Амжилт %', 'Чанар %', 'Бага–их', ...GRADES].map(v => ({ v, s: 'h' })), 26);
      R.clsS.forEach(c => row([{ v: c.cls, s: 'bc' }, { v: c.n, s: 'int' }, { v: round1(c.mean), s: 'num' }, { v: round1(c.meanP), s: lv(c.meanP, 1) }, { v: c.median, s: 'num' }, { v: c.pass, s: lv(c.pass, 1) }, { v: c.quality, s: lv(c.quality, 1) }, { v: `${fmtNum(c.min)}–${fmtNum(c.max)}`, s: 'c' }, ...GRADES.map(g => ({ v: c.grades[g] || '', s: 'int' }))]));
      row([{ v: 'НИЙТ', s: 'totl' }, { v: S.n, s: 'tot' }, { v: round1(S.mean), s: 'tot' }, { v: round1(S.meanP), s: 'tot' }, { v: S.median, s: 'tot' }, { v: S.pass, s: 'tot' }, { v: S.quality, s: 'tot' }, { v: `${fmtNum(S.min)}–${fmtNum(S.max)}`, s: 'tot' }, ...GRADES.map(g => ({ v: S.grades[g] || '', s: 'tot' }))]);
      blank();
    }
    const no = R.clsS.length > 1 ? 3 : 2;
    // 3. Сэдвээр + анхаарах даалгавар
    sec(`${no}. СЭДВИЙН ЭЗЭМШИЛ  ·  АНХААРАХ ДААЛГАВАР`);
    const tRows = R.topics.slice().sort((a, b) => a.p - b.p), qRows = R.attnQ;
    const hr = row([{ v: 'Сэдэв', s: 'hl' }, { v: '', s: 'h' }, { v: '', s: 'h' }, { v: 'Эзэмшил %', s: 'h' }, { v: 'Төлөв', s: 'h' }, { v: '', s: 'h' }, { v: '', s: 'h' }, null, { v: '№', s: 'h' }, { v: 'Сэдэв', s: 'hl' }, ...Array(3).fill({ v: '', s: 'h' }), { v: 'P %', s: 'h' }, { v: 'D', s: 'h' }, { v: 'Шалтгаан', s: 'hl' }, ...Array(Math.max(0, NC - 18)).fill({ v: '', s: 'h' })], 26);
    merge(hr, 0, 2); merge(hr, 4, 6); merge(hr, 9, 12); merge(hr, 15, NC - 1);
    for (let i = 0; i < Math.max(tRows.length, qRows.length, 1); i++) {
      const t = tRows[i], q = qRows[i];
      const cells = t ? [{ v: t.topic, s: 'n' }, { v: '', s: 'n' }, { v: '', s: 'n' }, { v: round1(t.p), s: lv(t.p, 1) }, { v: t.p >= 75 ? 'Сайн' : t.p >= 60 ? 'Хангалттай' : t.p >= 45 ? 'Анхаарах' : 'Яаралтай давтах', s: lv(t.p) }, { v: '', s: lv(t.p) }, { v: '', s: lv(t.p) }] : [null, null, null, null, null];
      while (cells.length < 8) cells.push(null);
      if (q) cells.push({ v: q.pos, s: 'bc' }, { v: q.topic, s: 'n' }, { v: '', s: 'n' }, { v: '', s: 'n' }, { v: '', s: 'n' }, { v: round1(q.P), s: lv(q.P + 15, 1) }, { v: q.D == null ? '' : Math.round(q.D * 100) / 100, s: 'num' }, { v: q.why, s: 'w' }, ...Array(Math.max(0, NC - 16)).fill({ v: '', s: 'w' }));
      else if (i === 0) cells.push({ v: 'Анхаарах даалгавар алга', s: 'note' });
      const rr = row(cells, q && q.why.length > 45 ? 24 : 0); if (t) { merge(rr, 0, 2); merge(rr, 4, 6); } if (q) { merge(rr, 9, 12); merge(rr, 15, NC - 1); }
    }
    blank();
    // 4. Сурагчдын дүн (+ даалгавар бүрийн оноо), доор нь даалгаврын шинжилгээ
    sec(`${no + 1}. СУРАГЧДЫН ДҮН  (Д1… — даалгавар бүрийн авсан оноо)`);
    const head = row(['№', 'Код', 'Овог нэр', 'Анги', 'Хув.', 'Оноо', '%', 'Дүн', ...Array.from({ length: nQ }, (_, i) => 'Д' + (i + 1))].map(v => ({ v, s: 'h' })));
    const sorted = [...rows].sort((a, b) => byClass(a.cls, b.cls) || b.p - a.p);
    sorted.forEach((x, i) => {
      const gi = GRADES.indexOf(letterGrade(x.p));
      row([{ v: i + 1, s: 'c' }, { v: x.code, s: 'c' }, { v: x.name, s: 'n' }, { v: x.cls, s: 'c' }, { v: varLet(e, x.variant - 1), s: 'c' }, { v: x.score, s: 'bnum' }, { v: round1(x.p), s: 'num' }, { v: letterGrade(x.p), s: gi < 3 ? 'good' : gi < 5 ? 'mid' : 'bad' },
        ...x.g.details.map((d, k) => d.pending ? { v: '?', s: 'c' } : { v: d.s, s: d.s >= (+x.qs[k].points) - 1e-9 ? 'c' : d.s > 0 ? 'midn' : 'badn' })]);
    });
    const pr = ['Даалгаврын гүйцэтгэл % (P)', '', '', '', '', '', '', ''].map(v => ({ v, s: 'totl' })), dr = ['Ялгах чадвар (D)', '', '', '', '', '', '', ''].map(v => ({ v, s: 'totl' }));
    const its = ANA.items(e, rows, 0);
    for (let i = 0; i < nQ; i++) { const it = its[i]; pr.push(it && it.n ? { v: Math.round(it.P), s: lv(it.P + 15, 1) } : { v: '', s: 'tot' }); dr.push(it && it.D != null ? { v: Math.round(it.D * 100) / 100, s: it.D < 0.2 ? 'badn' : 'num' } : { v: '', s: 'tot' }); }
    let rr = row(pr); merge(rr, 0, 7); rr = row(dr); merge(rr, 0, 7);
    blank();
    // 5. Дүгнэлт
    sec(`${no + 2}. ДҮГНЭЛТ, ЗӨВЛӨМЖ`);
    R.conc.forEach(c => { const x = row([{ v: '• ' + c, s: 'w' }], c.length > 150 ? 26 : 15); merge(x, 0, NC - 1); });
    blank();
    const nr = row([{ v: `Дүн: VIII ≥90%, VII ≥80%, VI ≥70%, V ≥60%, IV ≥50%, III ≥40%, II ≥30%, I <30%.  P — зөв гүйцэтгэсэн хувь, D — дээд/доод 27% бүлгийн зөрүү (<0,2 сул).  Ногоон — сайн, шар — дунд, улаан — анхаарах.`, s: 'note' }], 26); merge(nr, 0, NC - 1);
    const cols = [5, 7, 24, 8.5, 6, 7, 7, 6.5, ...Array(NC - 8).fill(nQ > 24 ? 4.2 : 5)];
    cols[G0 - 1] = Math.max(cols[G0 - 1], 8);
    XLSXS.write({ name: 'Дүгнэлт', cols, rows: out, merges, heights, landscape: false, fitHeight: 1 }, `dugnelt_${e.id}.xlsx`);
  }
};
