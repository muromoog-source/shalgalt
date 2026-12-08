/* Гар бичмэл цифр таних жижиг CNN (MNIST дээр сургасан, tools/train_digits.py).
   Бүтэц: conv5x5(16)→relu→pool2 → conv5x5(32)→relu→pool2 → fc(64)→relu → fc(10) */
const DIGIT = {
  W: null,
  load() {
    if (this.W) return this.W;
    const M = window.DIGIT_MODEL;
    if (!M) throw new Error('Цифр таних загвар (data/digit_model.js) ачаалагдаагүй');
    const raw = Uint8Array.from(atob(M.data), c => c.charCodeAt(0));
    const i8 = new Int8Array(raw.buffer);
    const W = {};
    for (const t of M.tensors) {
      const a = new Float32Array(t.size);
      for (let k = 0; k < t.size; k++) {
        const ch = Math.floor(k / t.per);
        a[k] = i8[t.off + k] * t.scale[ch];
      }
      W[t.name] = a;
    }
    this.W = W;
    return W;
  },

  conv(inp, C, H, Wd, w, b, O) { // 5x5, pad 2
    const out = new Float32Array(O * H * Wd);
    for (let o = 0; o < O; o++) for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) {
      let s = b[o];
      for (let c = 0; c < C; c++) for (let ky = 0; ky < 5; ky++) {
        const iy = y + ky - 2; if (iy < 0 || iy >= H) continue;
        const wo = ((o * C + c) * 5 + ky) * 5, io = (c * H + iy) * Wd;
        for (let kx = 0; kx < 5; kx++) {
          const ix = x + kx - 2; if (ix < 0 || ix >= Wd) continue;
          s += w[wo + kx] * inp[io + ix];
        }
      }
      out[(o * H + y) * Wd + x] = s > 0 ? s : 0;
    }
    return out;
  },
  pool(inp, C, H, Wd) {
    const h = H >> 1, w = Wd >> 1, out = new Float32Array(C * h * w);
    for (let c = 0; c < C; c++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (c * H + 2 * y) * Wd + 2 * x;
      out[(c * h + y) * w + x] = Math.max(inp[i], inp[i + 1], inp[i + Wd], inp[i + Wd + 1]);
    }
    return out;
  },
  fc(inp, w, b, O, relu) {
    const N = inp.length, out = new Float32Array(O);
    for (let o = 0; o < O; o++) {
      let s = b[o];
      for (let k = 0, wo = o * N; k < N; k++) s += w[wo + k] * inp[k];
      out[o] = relu && s < 0 ? 0 : s;
    }
    return out;
  },
  /* x: Float32Array(784), 0=цаас, 1=бэх → {d, p, probs} */
  predict(x) {
    const W = this.load();
    let a = this.conv(x, 1, 28, 28, W.c1w, W.c1b, 16);
    a = this.pool(a, 16, 28, 28);
    a = this.conv(a, 16, 14, 14, W.c2w, W.c2b, 32);
    a = this.pool(a, 32, 14, 14);
    a = this.fc(a, W.f1w, W.f1b, 64, true);
    a = this.fc(a, W.f2w, W.f2b, 10, false);
    const m = Math.max(...a);
    const e = Array.from(a, v => Math.exp(v - m)), s = e.reduce((p, q) => p + q, 0);
    const probs = e.map(v => v / s);
    let d = 0; for (let k = 1; k < 10; k++) if (probs[k] > probs[d]) d = k;
    return { d, p: probs[d], probs };
  },

  /* Найдвартай байдлыг нэмэх: зургийг ±1 пикселээр шилжүүлсэн 5 хувилбарын магадлалыг дундажлана */
  predictTTA(x) {
    const shift = (dx, dy) => { const o = new Float32Array(784); for (let y = 0; y < 28; y++) for (let xx = 0; xx < 28; xx++) { const sx = xx - dx, sy = y - dy; if (sx >= 0 && sy >= 0 && sx < 28 && sy < 28) o[y * 28 + xx] = x[sy * 28 + sx]; } return o; };
    const vs = [x, shift(1, 0), shift(-1, 0), shift(0, 1), shift(0, -1)];
    const probs = new Array(10).fill(0);
    vs.forEach(v => this.predict(v).probs.forEach((p, k) => probs[k] += p / vs.length));
    let d = 0; for (let k = 1; k < 10; k++) if (probs[k] > probs[d]) d = k;
    return { d, p: probs[d], probs };
  },

  /* Нүдний зургийг (ink: Float32Array n*n, 0..1) MNIST хэлбэрт оруулах.
     null буцаавал хоосон нүд. */
  normalize(ink, n) {
    // холбогдсон бүрэлдэхүүнээр шуугиан, хүрээний үлдэгдлийг хасах
    const on = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) on[i] = ink[i] > 0.35 ? 1 : 0;
    const lab = new Int32Array(n * n), comps = [];
    const st = [];
    for (let p = 0; p < n * n; p++) {
      if (!on[p] || lab[p]) continue;
      const id = comps.length + 1; lab[p] = id; st.push(p);
      const c = { id, n: 0, x0: n, x1: 0, y0: n, y1: 0, mass: 0 };
      while (st.length) {
        const q = st.pop(), x = q % n, y = (q / n) | 0;
        c.n++; c.mass += ink[q];
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const r = yy * n + xx;
          if (on[r] && !lab[r]) { lab[r] = id; st.push(r); }
        }
      }
      comps.push(c);
    }
    const e = 2;
    const keep = comps.filter(c => {
      if (c.n < n * n * 0.004) return false;                       // жижиг цэг
      const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
      const edgeLine = (h <= 3 && (c.y0 < e || c.y1 >= n - e) && w > n * 0.3) || (w <= 3 && (c.x0 < e || c.x1 >= n - e) && h > n * 0.3);
      return !edgeLine;
    });
    if (!keep.length) return null;
    const big = Math.max(...keep.map(c => c.mass));
    const ks = new Set(keep.filter(c => c.mass > big * 0.12).map(c => c.id));
    let x0 = n, x1 = 0, y0 = n, y1 = 0, tot = 0;
    for (let p = 0; p < n * n; p++) if (ks.has(lab[p])) {
      const x = p % n, y = (p / n) | 0; tot += ink[p];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (tot < n * n * 0.012 || Math.max(bw, bh) < n * 0.22) return null; // бараг хоосон
    // зөвхөн сонгосон бүрэлдэхүүн (+ ойр орчмын саарал пиксел)
    const src = new Float32Array(n * n);
    for (let p = 0; p < n * n; p++) {
      if (ks.has(lab[p])) src[p] = ink[p];
      else if (!on[p] && ink[p] > 0.1) {
        const x = p % n, y = (p / n) | 0;
        if (x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1) src[p] = ink[p];
      }
    }
    // 20x20 хайрцагт багтаах (харьцааг хадгалж), талбайн дунджаар
    const sc = 20 / Math.max(bw, bh);
    const ow = Math.max(1, Math.round(bw * sc)), oh = Math.max(1, Math.round(bh * sc));
    const small = new Float32Array(ow * oh);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const sx0 = x0 + x / sc, sx1 = x0 + (x + 1) / sc, sy0 = y0 + y / sc, sy1 = y0 + (y + 1) / sc;
      let s = 0, a = 0;
      for (let yy = Math.floor(sy0); yy < Math.ceil(sy1); yy++) for (let xx = Math.floor(sx0); xx < Math.ceil(sx1); xx++) {
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const wx = Math.min(sx1, xx + 1) - Math.max(sx0, xx), wy = Math.min(sy1, yy + 1) - Math.max(sy0, yy);
        const w = Math.max(0, wx) * Math.max(0, wy);
        s += src[yy * n + xx] * w; a += w;
      }
      small[y * ow + x] = a ? s / a : 0;
    }
    // массын төвөөр 28x28-д байрлуулах
    let mx = 0, my = 0, ms = 0;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const v = small[y * ow + x]; mx += v * x; my += v * y; ms += v; }
    const ox = Math.round(14 - (ms ? mx / ms : ow / 2) - 0.5), oy = Math.round(14 - (ms ? my / ms : oh / 2) - 0.5);
    const out = new Float32Array(784);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const X = x + ox, Y = y + oy;
      if (X >= 0 && Y >= 0 && X < 28 && Y < 28) out[Y * 28 + X] = Math.min(1, small[y * ow + x] * 1.15);
    }
    return out;
  }
};
