/* Өгөгдлийн сан — браузерийн localStorage-д хадгална */
const DB_KEY = 'shalgalt_db_v1';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const DB = {
  data: null,

  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); } catch (e) { d = null; }
    if (!d) {
      d = { students: [], questions: [], exams: [], results: [], settings: {} };
      this.data = d;
      this.seedDefault();
    }
    d.settings = Object.assign({ school: '', teacher: '', passPct: 60, qualityPct: 70, printNames: false, approver: 'М.Баянбулаг', approverTitle: '' }, d.settings || {});
    this.data = d;
    // Шинэ хувилбарт нэмэгдсэн бэлэн асуулт/шалгалтыг нэмэх (устгасныг дахин нэмэхгүй)
    if (window.DEFAULT_BANK) {
      if (!d.seeded) d.seeded = DEFAULT_BANK.questions.filter(q => !q.set).map(q => q.id).concat(DEFAULT_BANK.exams.filter(e => /^phys1[01]$/.test(e.id)).map(e => 'exam:' + e.id));
      const seen = new Set(d.seeded), qids = new Set(d.questions.map(q => q.id)), eids = new Set(d.exams.map(e => e.id));
      let added = 0;
      for (const q of DEFAULT_BANK.questions) if (!seen.has(q.id)) { if (!qids.has(q.id)) { d.questions.push(JSON.parse(JSON.stringify(q))); added++; } d.seeded.push(q.id); }
      for (const e of DEFAULT_BANK.exams) if (!seen.has('exam:' + e.id)) { if (!eids.has(e.id)) d.exams.push(JSON.parse(JSON.stringify(e))); d.seeded.push('exam:' + e.id); }
      // Бэлэн шалгалт шинэчлэгдсэн бол (rev ихэссэн: хувилбар нэмэгдсэн, хувилбарын нэр г.м.) хувилбаруудыг шинэчилнэ
      for (const e of DEFAULT_BANK.exams) {
        const x = d.exams.find(y => y.id === e.id);
        if (x && x.builtin && (x.rev || 0) < (e.rev || 0)) {
          x.variants = JSON.parse(JSON.stringify(e.variants)); x.name = e.name; x.rev = e.rev;
          if (e.varSlots) x.varSlots = e.varSlots.slice(); else delete x.varSlots;
          added++;
        }
      }
      // хуучин хувилбарт зураг нь файлын замаар (images/...) хадгалагдсан бол суулгасан зургаар солих
      const emb = new Map(DEFAULT_BANK.questions.filter(q => String(q.image).startsWith('data:')).map(q => [q.id, q.image]));
      for (const q of d.questions) if (String(q.image || '').startsWith('images/') && emb.has(q.id)) { q.image = emb.get(q.id); added++; }
      if (added) try { localStorage.setItem(DB_KEY, JSON.stringify(d)); } catch (e) {}
    }
    return d;
  },

  save(opts = {}) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(this.data));
      if (!opts.fromSync && typeof Sync !== 'undefined') Sync.schedule();
    } catch (e) {
      toast('Хадгалах зай дүүрсэн байна! Тохиргоо хэсгээс нөөц хуулбар авч, хуучин үр дүн/зургаа устгана уу.', 'err', 6000);
      throw e;
    }
  },

  /* Анхны асуултын сан (data/bank.js) — давхардуулахгүйгээр нэмнэ */
  seedDefault() {
    if (!window.DEFAULT_BANK) return 0;
    const d = this.data;
    const qids = new Set(d.questions.map(q => q.id));
    let n = 0;
    for (const q of DEFAULT_BANK.questions) {
      if (!qids.has(q.id)) { d.questions.push(JSON.parse(JSON.stringify(q))); n++; }
    }
    const eids = new Set(d.exams.map(e => e.id));
    for (const e of DEFAULT_BANK.exams) {
      if (!eids.has(e.id)) d.exams.push(JSON.parse(JSON.stringify(e)));
    }
    d.seeded = DEFAULT_BANK.questions.map(q => q.id).concat(DEFAULT_BANK.exams.map(e => 'exam:' + e.id));
    this.save();
    return n;
  },

  q(id) { return this.data.questions.find(q => q.id === id); },
  exam(id) { return this.data.exams.find(e => e.id === id); },
  studentByCode(code) { return this.data.students.find(s => s.code === code); },
  classes() { return [...new Set(this.data.students.map(s => s.cls))].sort(byClass); },
  topics(grade) {
    return [...new Set(this.data.questions.filter(q => !grade || q.grade == grade).map(q => q.topic))].sort(byClass);
  },
  variantQuestions(exam, vi) { return (exam.variants[vi] || []).map(id => this.q(id)).filter(Boolean); },

  /* 4 оронтой тоон код (1000–9999): Excel эхний 0-ийг устгадаг тул 1000-аас эхэлнэ */
  newCode(extraUsed) {
    const used = new Set(this.data.students.map(s => s.code));
    if (extraUsed) extraUsed.forEach(c => used.add(c));
    if (used.size >= 8999) throw new Error('Код дууссан');
    for (;;) {
      const c = String(1000 + crypto.getRandomValues(new Uint32Array(1))[0] % 9000);
      if (!used.has(c)) return c;
    }
  },
  /* Анги бүрт дараалалтай код олгох. Ангиудыг 1А, 1Б … 12В дарааллаар эрэмбэлж эхний 2 оронг 10, 11, 12 … гэж,
     сүүлийн 2 оронг ангийн жагсаалтын (овог, нэрийн цагаан толгойн) дугаараар өгнө. Жишээ: 4305 = 34-р анги, 5-р сурагч.
     Үр дүнгүүд шинэ кодод шилжинэ. Буцаах утга: { prefix: {анги: '43'}, changed } */
  assignSequentialCodes() {
    const classes = [...new Set(this.data.students.map(s => s.cls))].sort(byClass);
    if (classes.length > 89) throw new Error('Анги 89-өөс олон байна');
    const map = new Map(), prefix = {};
    classes.forEach((c, i) => {
      const pre = 10 + i;
      prefix[c] = String(pre);
      const list = this.data.students.filter(s => s.cls === c).sort(byName);
      if (list.length > 99) throw new Error(c + ' ангид 99-өөс олон сурагч байна');
      list.forEach((s, k) => map.set(s, String(pre * 100 + k + 1)));
    });
    const old2new = new Map();
    let changed = 0;
    for (const [s, code] of map) { if (s.code !== code) { old2new.set(s.code, code); changed++; } }
    for (const [s, code] of map) s.code = code;
    this.data.results.forEach(r => { if (old2new.has(r.code)) r.code = old2new.get(r.code); });
    this.data.settings.codePrefix = prefix;
    return { prefix, changed };
  },
  isCode(c) { return /^\d{4}$/.test(String(c || '')); },

  addStudent(cls, last, first, code) {
    code = (code || '').toString().trim();
    if (!this.isCode(code) || this.studentByCode(code)) code = this.newCode();
    const s = { id: uid(), cls: String(cls).trim(), last: String(last || '').trim(), first: String(first || '').trim(), code };
    this.data.students.push(s);
    return s;
  },

  /* Үр дүн: нэг шалгалт + нэг код = нэг үр дүн */
  upsertResult(r) {
    const d = this.data;
    const i = d.results.findIndex(x => x.examId === r.examId && x.code === r.code);
    if (i >= 0) d.results[i] = r; else d.results.push(r);
    this.save();
  },

  exportJSON() {
    return JSON.stringify(Object.assign({ app: 'shalgalt', exportedAt: Date.now() }, this.data));
  },

  /* Нөөц файлыг нэгтгэх (merge) эсвэл бүрэн солих */
  importJSON(text, mode = 'merge') {
    const inc = JSON.parse(text);
    if (!inc || !Array.isArray(inc.questions)) throw new Error('Буруу файл');
    if (mode === 'replace') {
      this.data = { students: inc.students || [], questions: inc.questions || [], exams: inc.exams || [], results: inc.results || [], settings: inc.settings || {} };
      this.save();
      return;
    }
    const d = this.data;
    const mergeBy = (arr, add, key) => {
      const idx = new Map(arr.map((x, i) => [key(x), i]));
      for (const x of add || []) {
        const k = key(x);
        if (idx.has(k)) {
          const cur = arr[idx.get(k)];
          // үр дүнгийн хувьд шинэ уншилтыг үлдээнэ
          if (x.scannedAt == null || (cur.scannedAt || 0) <= x.scannedAt) arr[idx.get(k)] = x;
        } else { idx.set(k, arr.length); arr.push(x); }
      }
    };
    mergeBy(d.questions, inc.questions, x => x.id);
    mergeBy(d.exams, inc.exams, x => x.id);
    mergeBy(d.students, inc.students, x => x.code);
    mergeBy(d.results, inc.results, x => x.examId + '|' + x.code);
    this.save();
  }
};

/* Дүгнэх */
function gradeAnswers(questions, answers) {
  let score = 0, max = 0;
  const details = questions.map((q, i) => {
    const a = answers[i] == null ? '' : answers[i];
    max += +q.points || 0;
    let s = 0, groups = null;
    let pending = false;
    if (q.type === 'mc') {
      s = a === q.answer ? +q.points : 0;
    } else if (q.type === 'open') {          // задгай: багш гараар оруулсан оноо ('' = хараахан оруулаагүй)
      if (a === '' || a == null || isNaN(parseFloat(String(a).replace(',', '.')))) pending = true;   // хуудсан дээрх дугуйн үсэг бол оноо биш
      else s = Math.max(0, Math.min(+q.points, parseFloat(String(a).replace(',', '.')) || 0));
    } else {
      const gs = fillGroups(q), parts = fillParts(q, a);
      groups = gs.map((g, k) => parts[k].replace(/_/g, '') === g);
      s = (+q.points) * groups.filter(Boolean).length / gs.length;
    }
    score += s;
    return { s: Math.round(s * 100) / 100, ok: s >= (+q.points) - 1e-9, groups, pending };
  });
  return { score: Math.round(score * 100) / 100, max, details };
}

/* Дүнгийн шатлал I–VIII: 90%↑ VIII, 80%↑ VII, … 30%↑ II, 30%↓ I */
const GRADES = ['VIII', 'VII', 'VI', 'V', 'IV', 'III', 'II', 'I'];
const GRADE_MIN = [90, 80, 70, 60, 50, 40, 30, 0];
const GRADE_COL = ['#15803d', '#16a34a', '#65a30d', '#a3a312', '#ca8a04', '#ea580c', '#dc2626', '#991b1b'];
function letterGrade(p) { return GRADES[GRADE_MIN.findIndex(m => p >= m - 1e-9)] || 'I'; }
const gradeRange = i => i === GRADES.length - 1 ? '<30%' : GRADE_MIN[i] + '%+';
