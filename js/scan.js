/* OMR уншигч: зураг → булангийн тэмдэг → гомографи → QR → дугуйн бүрхэлт */
const OMR = {
  MAXSIDE: 1600,
  FILL_T: 0.55,      // дугуйг будсан гэж үзэх бүрхэлтийн босго
  DARK_T: 0.22,      // орчны дунджаас хэр бараан байвал "бараан" пиксел

  toGray(img) {
    const w0 = img.videoWidth || img.naturalWidth || img.width, h0 = img.videoHeight || img.naturalHeight || img.height;
    const k = Math.min(1, this.MAXSIDE / Math.max(w0, h0));
    const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const id = ctx.getImageData(0, 0, w, h).data;
    const g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (id[j] * 77 + id[j + 1] * 151 + id[j + 2] * 28) >> 8;
    return { g, w, h, canvas: c };
  },

  integral(g, w, h) {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += g[y * w + x];
        I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
      }
    }
    return I;
  },
  boxMean(I, w, h, x, y, r) {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1);
    const W = w + 1;
    const s = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
    return s / ((x1 - x0) * (y1 - y0));
  },

  /* Булангийн хар дөрвөлжин тэмдгүүдийг хайх */
  findMarkers(G, I) {
    const { g, w, h } = G;
    const r = Math.round(Math.max(w, h) / 14);
    const bin = new Uint8Array(w * h);
    const W = w + 1;
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const s = I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
        const m = s / ((x1 - x0) * (y1 - y0));
        bin[y * w + x] = (g[y * w + x] < m * 0.72 && g[y * w + x] < 140) ? 1 : 0;
      }
    }
    // холбогдсон бүрэлдэхүүн
    const lab = new Int32Array(w * h);
    const stack = new Int32Array(w * h);
    const comps = [];
    const minA = w * h * 0.00004, maxA = w * h * 0.02;
    let id = 0;
    for (let p = 0; p < w * h; p++) {
      if (!bin[p] || lab[p]) continue;
      id++;
      let sp = 0; stack[sp++] = p; lab[p] = id;
      let n = 0, sx = 0, sy = 0, minx = w, maxx = 0, miny = h, maxy = 0;
      while (sp) {
        const q = stack[--sp];
        const x = q % w, y = (q / w) | 0;
        n++; sx += x; sy += y;
        if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
        if (x > 0 && bin[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack[sp++] = q - 1; }
        if (x < w - 1 && bin[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack[sp++] = q + 1; }
        if (y > 0 && bin[q - w] && !lab[q - w]) { lab[q - w] = id; stack[sp++] = q - w; }
        if (y < h - 1 && bin[q + w] && !lab[q + w]) { lab[q + w] = id; stack[sp++] = q + w; }
      }
      if (n < minA || n > maxA) continue;
      const bw = maxx - minx + 1, bh = maxy - miny + 1;
      const ar = bw / bh, fill = n / (bw * bh);
      if (ar < 0.55 || ar > 1.8 || fill < 0.55) continue;
      // дөрвөлжин эсэх: булангууд нь бөглөрсөн байх (дугуйнаас ялгах)
      comps.push({ x: sx / n, y: sy / n, n, bw, bh, fill });
    }
    comps.sort((a, b) => b.n - a.n);
    return comps.slice(0, 14);
  },

  /* 4 тэмдгийн хамгийн сайн хослол */
  pickQuad(c) {
    const ASP = (SHEET.M[1][0] - SHEET.M[0][0]) / (SHEET.M[3][1] - SHEET.M[0][1]);
    const found = [];
    const n = c.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let d = b + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const pts = [c[a], c[b], c[d], c[e]];
      const ns = pts.map(p => p.n);
      const ar = Math.max(...ns) / Math.min(...ns);
      if (ar > 6) continue;
      const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4, cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;
      pts.sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
      // гүдгэр эсэх
      let sign = 0, ok = true;
      for (let i = 0; i < 4; i++) {
        const p = pts[i], q = pts[(i + 1) % 4], r = pts[(i + 2) % 4];
        const cr = (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
        const s = Math.sign(cr);
        if (!sign) sign = s; else if (s !== sign) { ok = false; break; }
      }
      if (!ok) continue;
      const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
      const s01 = dist(pts[0], pts[1]), s12 = dist(pts[1], pts[2]), s23 = dist(pts[2], pts[3]), s30 = dist(pts[3], pts[0]);
      const A = (s01 + s23) / 2, B = (s12 + s30) / 2;
      const asp = Math.min(A, B) / Math.max(A, B);
      const opp = Math.max(s01, s23) / Math.min(s01, s23) + Math.max(s12, s30) / Math.min(s12, s30) - 2;
      if (Math.abs(asp - ASP) > 0.22 || opp > 0.8) continue;
      // тэмдгийн хэмжээ ба хуудасны хэмжээний харьцаа
      const markPx = Math.sqrt(ns.reduce((x, y) => x + y, 0) / 4);
      // бүтэн (урт тал 188 мм) эсвэл хагас (урт тал 126 мм) хуудас
      const sizeErr = Math.min(...[188, 126].map(L => Math.abs(Math.log(markPx / (Math.max(A, B) / (L / SHEET.MARK))))));
      if (sizeErr > 0.7) continue;
      const quadArea = A * B;
      const score = Math.abs(asp - ASP) * 3 + opp * 0.6 + Math.log(ar) * 0.3 + sizeErr - Math.log(quadArea / (this._W * this._H)) * 0.6;
      found.push({ pts, score, A, B });
    }
    return found.sort((a, b) => a.score - b.score).slice(0, 6);
  },

  /* sheet(x,y) → image(u,v) гомографи */
  homography(src, dst) {
    const A = [], bb = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); bb.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); bb.push(v);
    }
    const n = 8;
    for (let i = 0; i < n; i++) {
      let mx = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[mx][i])) mx = r;
      [A[i], A[mx]] = [A[mx], A[i]]; [bb[i], bb[mx]] = [bb[mx], bb[i]];
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = A[r][i] / A[i][i];
        for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
        bb[r] -= f * bb[i];
      }
    }
    const h = bb.map((v, i) => v / A[i][i]);
    return (x, y) => {
      const z = h[6] * x + h[7] * y + 1;
      return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z];
    };
  },

  /* QR хэсгийг тэгшитгэж jsQR-ээр унших */
  readQrRect(G, H) {
    return this._qr(G, H, 1.2, 300) || this._qr(G, H, 2.4, 220);
  },
  _qr(G, H, m, N) {
    const { x, y, s } = SHEET.QR;
    const pad = 30, T = N + 2 * pad;
    const vals = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [u, v] = H(x - m + (s + 2 * m) * (i + 0.5) / N, y - m + (s + 2 * m) * (j + 0.5) / N);
      vals[j * N + i] = (u >= 0 && v >= 0 && u < G.w - 1 && v < G.h - 1) ? this.gray(G, u, v) : 255;
    }
    // тодруулах: 5–95 хувийн утгаар сунгах
    const srt = Float32Array.from(vals).sort();
    const lo = srt[Math.floor(srt.length * 0.05)], hi = srt[Math.floor(srt.length * 0.95)];
    const k = 255 / Math.max(20, hi - lo), mid = (lo + hi) / 2;
    for (const bin of [false, true]) {
      const out = new Uint8ClampedArray(T * T * 4).fill(255);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const g = vals[j * N + i];
        const val = bin ? (g < mid ? 0 : 255) : (g - lo) * k;
        const o = ((j + pad) * T + i + pad) * 4;
        out[o] = out[o + 1] = out[o + 2] = val;
      }
      const r = jsQR(out, T, T, { inversionAttempts: 'dontInvert' });
      if (r) return r.data;
    }
    return null;
  },


  /* Нэг зургийг бүрэн боловсруулах */
  process(img, opts = {}) {
    const G = this.toGray(img);
    const I = this.integral(G.g, G.w, G.h);
    this._W = G.w; this._H = G.h;
    const comps = this.findMarkers(G, I);
    if (comps.length < 4) return { ok: false, error: 'Булангийн 4 хар тэмдэг олдсонгүй', G };
    const quads = this.pickQuad(comps);
    if (!quads.length) return { ok: false, error: 'Хуудасны булангууд тодорхойлогдсонгүй', G, comps };
    const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    // half=false: TL→TR богино тал (босоо A5); half=true: TL→TR урт тал (хагас хуудас хэвтээ)
    const orient = (quad, half) => {
      let pts = quad.pts.slice(), start = 0, bestS = Infinity;
      pts.forEach((p, i) => { if (p.x + p.y < bestS) { bestS = p.x + p.y; start = i; } });
      pts = [...pts.slice(start), ...pts.slice(0, start)];
      if ((dist(pts[0], pts[1]) > dist(pts[1], pts[2])) !== !!half) pts = [...pts.slice(1), pts[0]];
      return [pts, [...pts.slice(2), ...pts.slice(0, 2)]];
    };
    const GEOMS = [false, true];
    // Эхлээд хамгийн сайн хослол; QR олдохгүй бол бүтэн зургаас QR хайна; дараа нь бусад хослолыг
    // (A4 дээр 2 хуудас зэрэг харагдах үед) QR-ээр шалгана
    let H = null, qr = null, corners = null, quad = quads[0];
    const tryQuad = qd => {
      for (const half of GEOMS) for (const t of orient(qd, half)) {
        const h = this.homography(sheetGeom(half).M, t.map(p => [p.x, p.y]));
        const d = this.readQrRect(G, h);
        const q = d && parseQr(d);
        if (q && !!q.half === half) { H = h; qr = q; corners = t; quad = qd; return true; }
      }
      return false;
    };
    const tries = orient(quads[0]);
    if (!tryQuad(quads[0])) {
      const c = G.canvas.getContext('2d');
      const im = c.getImageData(0, 0, G.w, G.h);
      const r = jsQR(im.data, G.w, G.h);
      if (r && parseQr(r.data)) {
        const qc = [(r.location.topLeftCorner.x + r.location.bottomRightCorner.x) / 2, (r.location.topLeftCorner.y + r.location.bottomRightCorner.y) / 2];
        // QR-ийн байрлалд тохирох хослолыг сонгох
        let bd = Infinity;
        const half = !!parseQr(r.data).half, GM = sheetGeom(half).M;
        for (const qd of quads) for (const t of orient(qd, half)) {
          const h = this.homography(GM, t.map(p => [p.x, p.y]));
          const e = h(SHEET.QR.x + SHEET.QR.s / 2, SHEET.QR.y + SHEET.QR.s / 2);
          const dd = Math.hypot(e[0] - qc[0], e[1] - qc[1]) + qd.score * 20;
          if (dd < bd) { bd = dd; H = h; corners = t; quad = qd; }
        }
        qr = parseQr(r.data);
      } else {
        for (const qd of quads.slice(1)) if (tryQuad(qd)) break;
      }
    }
    if (!H) {
      const t = tries[0];
      const h = this.homography(SHEET.M, t.map(p => [p.x, p.y]));
      const ctx = { G, I, H: h, quad: quads[0], corners: t, alt: this.homography(SHEET.M, tries[1].map(p => [p.x, p.y])) };
      if (opts.qr) return this.readWith(ctx, opts.qr, true);
      return { ok: false, needQr: true, error: 'QR код уншигдсангүй — шалгалтаа сонгоод уншуулж болно', G, corners: t, ctx };
    }
    return this.readWith({ G, I, H, quad, corners }, qr);
  },

  /* Хуудасны байрлал (H) мэдэгдсэн үед: шалгалтын загвараар хариултыг унших.
     manual=true: QR-гүй, багш шалгалтаа сонгосон */
  readWith(ctx, qr, manual) {
    const { G, I, quad, corners } = ctx;
    let H = ctx.H;
    const exam = DB.exam(qr.examId);
    if (!exam) return { ok: false, error: `Энэ төхөөрөмжид "${qr.examId}" шалгалт алга. Тохиргоо → Өгөгдөл импортлох.`, G, qr };
    const common = !!qr.common;
    const struct = common ? examStructure(exam) : null;
    if (common && !struct) return { ok: false, error: 'Шалгалтын хувилбаруудын бүтэц өөрчлөгдсөн тул энэ хуудсыг уншиж чадахгүй', G, qr };
    let variant = qr.variant || 0;
    if (!common && !variant) return { ok: false, error: 'QR-д хувилбар алга', G, qr };
    const shape = common ? structQuestions(struct) : DB.variantQuestions(exam, variant - 1);
    const half = !!qr.half;
    const L = sheetLayout(common ? null : shape, exam, qr.mode, common, half);
    const pxmm = half ? Math.max(quad.A, quad.B) / (SHEET.HALF.M[1][0] - SHEET.HALF.M[0][0]) : quad.B / (SHEET.M[3][1] - SHEET.M[0][1]);
    const winR = Math.max(4, Math.round(pxmm * 5));
    // QR-гүй үед хуудасны чиг тодорхойгүй: 2 чигээс тэмдгүүдийн будалт илүү «хариулт шиг» байгааг сонгоно
    if (manual && ctx.alt) {
      // Толгой хэсгийн хэвтээ хар шугам (y = 48.5 мм) зөв чигт бараан харагдана — түүгээр чигийг сонгоно
      const lineScore = h => {
        let n = 0;
        for (let x = 16; x <= 132; x += 4) {
          let mn = 255;
          for (let dy = -1; dy <= 1; dy += 0.25) { const [u, v] = h(x, 48.5 + dy); const ui = Math.round(u), vi = Math.round(v); if (ui >= 0 && vi >= 0 && ui < G.w && vi < G.h) mn = Math.min(mn, G.g[vi * G.w + ui]); }
          const [u, v] = h(x, 48.5); const ui = Math.round(u), vi = Math.round(v);
          if (ui >= 0 && vi >= 0 && ui < G.w && vi < G.h && mn < this.boxMean(I, G.w, G.h, ui, vi, winR) * 0.75) n++;
        }
        return n;
      };
      if (lineScore(ctx.alt) > lineScore(H)) H = ctx.alt;
    }
    const marks = [];
    for (const b of [...L.bubbles, ...(L.varBubbles || [])]) {
      let dark = 0, tot = 0;
      const rr = b.r * 0.62;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        if (i * i + j * j > 10) continue;
        const [u, v] = H(b.x + rr * i / 3, b.y + rr * j / 3);
        const ui = Math.round(u), vi = Math.round(v);
        if (ui < 0 || vi < 0 || ui >= G.w || vi >= G.h) continue;
        const m = this.boxMean(I, G.w, G.h, ui, vi, winR);
        tot++;
        if (G.g[vi * G.w + ui] < m * (1 - this.DARK_T)) dark++;
      }
      const [cx, cy] = H(b.x, b.y);
      marks.push(Object.assign({}, b, { f: tot ? dark / tot : 0, cx, cy, pr: b.r * pxmm }));
    }
    // Хувилбар: QR-д байхгүй бол будсан дугуйгаас
    let varIssue = null;
    if (common && !variant) {
      const vm = marks.filter(m => m.kind === 'var').sort((a, b) => b.f - a.f);
      const on = vm.filter(m => m.f >= this.FILL_T && m.f > vm[0].f - 0.25);
      if (on.length === 1) {
        on[0].on = true;
        let vi = exam.variants.findIndex((_, i) => varSlot(exam, i) === on[0].opt);   // хуудасны дугуй → сайтын хувилбар
        // 2 хувилбартай шалгалтад В → А, Г → Б (4 дугуйтай ч, 2 дугуйтай хуучин хуудас ч уншина)
        if (vi < 0 && !exam.varSlots && exam.variants.length && 4 % exam.variants.length === 0) vi = on[0].opt % exam.variants.length;
        if (vi >= 0) variant = vi + 1; else varIssue = 'absent';
      }
      else { varIssue = on.length ? 'multi' : 'none'; on.forEach(m => m.on = true); }
    }
    const qs = variant ? DB.variantQuestions(exam, variant - 1) : null;
    const boxes = L.boxes.map(bx => this.readBox(G, H, bx, pxmm));
    const answers = this.decide(shape, marks.filter(m => m.kind !== 'var'), boxes);
    const lowConf = boxes.filter(b => !b.blank && b.p < this.DIGIT_CONF).map(b => b.q + ':' + b.letter);
    // Сурагчийн код: QR-д байвал түүнийг, үгүй бол гараар бичсэн 4 цифрийг уншина
    let code = qr.code, codeSrc = 'qr', codeLow = false, codeBoxes = [], codeRaw = '', codeCands = [];
    if (!code) {
      codeBoxes = L.codeBoxes.map(bx => this.readBox(G, H, bx, pxmm));
      const m = this.matchCode(codeBoxes, exam);
      code = m.code; codeSrc = 'hand'; codeLow = m.low; codeRaw = m.raw; codeCands = m.cands;
    }
    return { ok: true, qr, exam, variant: variant || null, varIssue, common, questions: qs, answers, marks, boxes, lowConf, corners, G, H,
      code, codeSrc, codeLow, codeBoxes, codeRaw, codeCands, manualQr: !!manual, ctx: Object.assign({}, ctx, { H }) };
  },

  /* Гараар бичсэн кодыг бүртгэлтэй кодуудтай магадлалаар тулгах */
  matchCode(boxes, exam) {
    const raw = boxes.map(b => b.blank ? '_' : String(b.d)).join('');
    let pool = DB.data.students;
    // Шалгалтын анги (жишээ нь 10) мэдэгдэж байвал зөвхөн тэр түвшний сурагчдаас хайна — андуурах магадлал эрс буурна
    if (exam && exam.grade) { const g = pool.filter(s => parseInt(s.cls, 10) === +exam.grade); if (g.length) pool = g; }
    const known = pool.map(s => s.code).filter(c => /^\d{4}$/.test(c));
    if (raw === '____') return { code: '', raw, low: true, cands: [] };
    if (!known.length) return { code: raw.includes('_') ? '' : raw, raw, low: raw.includes('_') || boxes.some(b => !b.blank && b.p < this.DIGIT_CONF), cands: [] };
    const sc = known.map(c => {
      let ll = 0, minp = 1;
      boxes.forEach((b, i) => { const p = b.blank ? 0.01 : Math.max(1e-6, b.probs[+c[i]]); ll += Math.log(p); minp = Math.min(minp, p); });
      return { code: c, ll, minp };
    }).sort((a, b) => b.ll - a.ll);
    const best = sc[0], second = sc[1];
    const margin = second ? best.ll - second.ll : 99;
    // Эргэлзээтэй гэж тэмдэглэх: 2-р нэр дэвшигчээс 100 дахин ихгүй, эсвэл аль нэг цифр маш бага магадлалтай
    const low = !(margin > Math.log(100) && best.minp > 0.08);
    return { code: best.code, raw, low, cands: sc.slice(0, 5).map(x => x.code) };
  },

  DIGIT_CONF: 0.85,
  N: 40,
  gray(G, u, v) { // bilinear
    const x = Math.max(0, Math.min(G.w - 1.001, u)), y = Math.max(0, Math.min(G.h - 1.001, v));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, w = G.w, g = G.g, i = y0 * w + x0;
    return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
  },
  /* Гараар бичсэн нүдийг уншиж цифр таних */
  readBox(G, H, bx, pxmm) {
    const N = this.N, inset = 0.75;
    // цаасны гэрэлтэлт: нүдний гадна талын хүрээн дээрх цэгүүдийн медиан
    const ring = [];
    const o = 1.0;
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      for (const [sx, sy] of [[bx.x - o + (bx.w + 2 * o) * t, bx.y - o], [bx.x - o + (bx.w + 2 * o) * t, bx.y + bx.h + o],
                              [bx.x - o, bx.y - o + (bx.h + 2 * o) * t], [bx.x + bx.w + o, bx.y - o + (bx.h + 2 * o) * t]]) {
        const [u, v] = H(sx, sy); ring.push(this.gray(G, u, v));
      }
    }
    ring.sort((a, b) => a - b);
    const bg = Math.max(40, ring[Math.floor(ring.length * 0.6)]);
    const iw = bx.w - 2 * inset, ih = bx.h - 2 * inset, side = Math.max(iw, ih);
    const cx = bx.x + bx.w / 2, cy = bx.y + bx.h / 2;
    const ink = new Float32Array(N * N), crop = new Uint8ClampedArray(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const sx = cx - side / 2 + side * (i + 0.5) / N, sy = cy - side / 2 + side * (j + 0.5) / N;
      const [u, v] = H(sx, sy);
      const g = this.gray(G, u, v);
      crop[j * N + i] = Math.min(255, g / bg * 235);
      if (Math.abs(sx - cx) > iw / 2 || Math.abs(sy - cy) > ih / 2) continue;
      ink[j * N + i] = Math.max(0, Math.min(1, (bg * 0.86 - g) / (bg * 0.42)));
    }
    const x = DIGIT.normalize(ink, N);
    const [ux, vy] = H(cx, cy);
    const quad = [[bx.x, bx.y], [bx.x + bx.w, bx.y], [bx.x + bx.w, bx.y + bx.h], [bx.x, bx.y + bx.h]].map(([a, b]) => H(a, b));
    if (!x) return { q: bx.q, letter: bx.letter, group: bx.group, gpos: bx.gpos, blank: true, d: null, p: 1, crop, cx: ux, cy: vy, quad, pr: pxmm };
    const r = DIGIT.predictTTA(x);
    return { q: bx.q, letter: bx.letter, group: bx.group, gpos: bx.gpos, blank: false, d: r.d, p: r.p, probs: r.probs, crop, norm: x, cx: ux, cy: vy, quad, pr: pxmm };
  },

  /* Хариултыг унших. Нөхөх даалгавар: хэсэг бүрийг таслалаар тусгаарласан мөр ('_' = хоосон нүд) */
  decide(qs, marks, boxes = []) {
    const T = this.FILL_T;
    const pick = arr => {
      const s = arr.slice().sort((a, b) => b.f - a.f);
      if (!s.length || s[0].f < T) return { v: '', sel: [] };
      const sel = s.filter(m => m.f >= T && m.f > s[0].f - 0.25);
      if (sel.length > 1) return { v: '*', sel };
      return { v: null, sel };
    };
    return qs.map((q, qi) => {
      const mine = marks.filter(m => m.q === qi);
      if (q.type === 'open') return '';       // багш дараа нь гараар оруулна
      if (q.type === 'mc') {
        const r = pick(mine);
        r.sel.forEach(m => m.on = true);
        return r.v === null ? LETTERS[r.sel[0].opt] : r.v;
      }
      const bs = boxes.filter(b => b.q === qi);
      return fillGroups(q).map((g, gi) => {
        let s = '';
        for (let j = 0; j < g.length; j++) {
          if (bs.length) { const b = bs.find(x => x.group === gi && x.gpos === j); s += b && !b.blank ? String(b.d) : '_'; continue; }
          const r = pick(mine.filter(m => m.group === gi && m.gpos === j));
          r.sel.forEach(m => m.on = true);
          s += r.v === null ? String(r.sel[0].digit) : (r.v === '' ? '_' : '*');
        }
        return s;
      }).join(',');
    });
  },

  /* Үр дүнг зураг дээр зурах */
  drawOverlay(res, canvas) {
    const G = res.G;
    canvas.width = G.w; canvas.height = G.h;
    const c = canvas.getContext('2d');
    c.drawImage(G.canvas, 0, 0);
    if (res.corners) {
      c.strokeStyle = res.ok ? '#16a34a' : '#f59e0b'; c.lineWidth = 4;
      c.beginPath();
      res.corners.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.closePath(); c.stroke();
    } else if (res.comps) {
      c.fillStyle = 'rgba(245,158,11,.6)';
      res.comps.forEach(p => { c.beginPath(); c.arc(p.x, p.y, 8, 0, 7); c.fill(); });
    }
    if (!res.ok) return;
    const qs = res.questions;
    for (const b of [...(res.boxes || []), ...(res.codeBoxes || [])]) {
      const low = !b.blank && b.p < this.DIGIT_CONF;
      const want = b.q >= 0 && qs ? keyDigit(qs[b.q], b) : null;
      c.strokeStyle = b.blank ? '#9ca3af' : low ? '#f59e0b' : want == null ? '#2563eb' : (String(b.d) === want ? '#16a34a' : '#dc2626');
      c.lineWidth = 3;
      c.beginPath(); b.quad.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.stroke();
      if (!b.blank) {
        c.font = `bold ${Math.round(b.pr * 4)}px Arial`; c.fillStyle = c.strokeStyle;
        c.fillText(String(b.d), b.quad[1][0] + 2, b.quad[1][1] + b.pr * 3);
      }
    }
    for (const m of res.marks) {
      const q = qs && qs[m.q];
      const neutral = m.kind === 'var' || !q;          // хувилбарын дугуй эсвэл хувилбар тодорхойгүй
      const isKey = !neutral && isKeyBubble(q, m);
      c.lineWidth = 2;
      if (m.on) {
        c.strokeStyle = neutral ? '#2563eb' : isKey ? '#16a34a' : '#dc2626';
        c.fillStyle = neutral ? 'rgba(37,99,235,.35)' : isKey ? 'rgba(22,163,74,.35)' : 'rgba(220,38,38,.35)';
        c.beginPath(); c.arc(m.cx, m.cy, m.pr * 1.25, 0, 7); c.fill(); c.stroke();
      } else if (isKey) {
        c.strokeStyle = '#2563eb';
        c.beginPath(); c.arc(m.cx, m.cy, m.pr * 1.25, 0, 7); c.stroke();
      }
    }
  }
};
