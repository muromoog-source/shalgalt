/* Анализ: анги, даалгавар, сэдэв, хувилбар бүрээр */
const ANA = {
  /* Шалгалтын бүх үр дүнг сурагчийн мэдээлэлтэй нь холбох */
  rows(exam) {
    return DB.data.results.filter(r => r.examId === exam.id).map(r => {
      const st = DB.studentByCode(r.code);
      const qs = DB.variantQuestions(exam, r.variant - 1);
      const g = gradeAnswers(qs, r.answers);
      return {
        r, st, qs, g, code: r.code, cls: st ? st.cls : (r.cls || 'Тодорхойгүй'),
        name: st ? `${st.last} ${st.first}` : '(бүртгэлгүй код)', variant: r.variant,
        score: g.score, max: g.max, p: g.max ? g.score / g.max * 100 : 0
      };
    });
  },

  summary(rows) {
    const S = DB.data.settings;
    const ps = rows.map(x => x.p), sc = rows.map(x => x.score);
    const grades = Object.fromEntries(GRADES.map(k => [k, 0]));
    rows.forEach(x => grades[letterGrade(x.p)]++);
    return {
      n: rows.length, mean: mean(sc), meanP: mean(ps), median: median(sc), sd: stdev(sc),
      min: sc.length ? Math.min(...sc) : 0, max: sc.length ? Math.max(...sc) : 0,
      maxPts: rows[0] ? rows[0].max : 0,
      pass: pct(ps.filter(p => p >= S.passPct).length, ps.length),
      quality: pct(ps.filter(p => p >= S.qualityPct).length, ps.length),
      grades
    };
  },

  /* Даалгавар бүрийн шинжилгээ (байрлалаар; хувилбар сонговол тухайн хувилбараар) */
  items(exam, rows, variant) {
    const use = variant ? rows.filter(x => x.variant === variant) : rows;
    const nPos = Math.max(0, ...exam.variants.map(v => v.length));
    const sorted = [...use].sort((a, b) => b.p - a.p);
    const k = Math.max(1, Math.round(sorted.length * 0.27));
    const upper = new Set(sorted.slice(0, k)), lower = new Set(sorted.slice(-k));
    const out = [];
    for (let i = 0; i < nPos; i++) {
      const it = { pos: i, n: 0, sumS: 0, sumMax: 0, ok: 0, up: 0, upN: 0, lo: 0, loN: 0, opts: {}, blank: 0, multi: 0, topics: new Set(), q: null, groupOk: [] };
      for (const x of use) {
        const q = x.qs[i]; if (!q) continue;
        const d = x.g.details[i], a = x.r.answers[i] || '';
        it.q = it.q || q; it.topics.add(q.topic);
        it.n++; it.sumS += d.s; it.sumMax += +q.points;
        const frac = d.s / (+q.points || 1);
        it.ok += frac;
        if (upper.has(x)) { it.up += frac; it.upN++; }
        if (lower.has(x)) { it.lo += frac; it.loN++; }
        if (q.type === 'mc') {
          if (!a) it.blank++; else if (a === '*') it.multi++; else it.opts[a] = (it.opts[a] || 0) + 1;
        } else {
          if (fillBlank(a)) it.blank++;
          (d.groups || []).forEach((g, gi) => { it.groupOk[gi] = (it.groupOk[gi] || 0) + (g ? 1 : 0); });
        }
      }
      it.P = it.n ? it.ok / it.n * 100 : 0;
      it.D = (it.upN && it.loN && use.length >= 4) ? (it.up / it.upN - it.lo / it.loN) : null;
      out.push(it);
    }
    return out;
  },

  topics(rows) {
    const m = new Map();
    for (const x of rows) x.qs.forEach((q, i) => {
      const t = m.get(q.topic) || { topic: q.topic, s: 0, max: 0, n: 0 };
      t.s += x.g.details[i].s; t.max += +q.points; t.n++;
      m.set(q.topic, t);
    });
    return [...m.values()].map(t => Object.assign(t, { p: t.max ? t.s / t.max * 100 : 0 })).sort((a, b) => a.p - b.p);
  },

  pLabel(P) {
    if (P >= 80) return ['Хялбар', 'easy'];
    if (P >= 40) return ['Дунд', 'mid'];
    return ['Хүнд', 'hard'];
  },
  dLabel(D) {
    if (D == null) return ['–', ''];
    if (D >= 0.4) return ['Маш сайн', 'easy'];
    if (D >= 0.3) return ['Сайн', 'easy'];
    if (D >= 0.2) return ['Дунд', 'mid'];
    return ['Сул', 'hard'];
  }
};
